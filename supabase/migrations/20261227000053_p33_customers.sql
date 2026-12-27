-- ============================================================
-- Phase 33 / 53: a customer list (docs/customers.md)
--
--   customers          name, phone, address and a note. Once per company for each name; capitals and spaces do not count.
--   tasks.customer_id, task_repeats.customer_id
--                      the customer the name on the work belongs to. The name stays on the task, and a trigger keeps
--                      the two together: a name that is not in the list yet is added to it.
--   rename_customer(), join_customers()
--                      change the name on all their work too, without the work counting as changed
--   customer_work()    how much work each customer had, for the list
--
-- STATUS: APPLIED to the live database on 2026-12-27
--
-- Existing work is linked by its name. Its updated_at stays as it was.
-- The server before this one keeps working with it. Apply before deploying the server that uses it.
--
-- Rollback:
--   drop function public.customer_work(uuid); drop function public.join_customers(uuid, uuid, uuid);
--   drop function public.rename_customer(uuid, uuid, text);
--   drop trigger trg_link_customer on public.tasks; drop trigger trg_link_customer on public.task_repeats;
--   alter table public.tasks drop column customer_id; alter table public.task_repeats drop column customer_id;
--   drop table public.customers; drop function private.link_customer(); drop function private.customer_name(text);
--   and private.set_updated_at() as in migration 10.
-- ============================================================
begin;
set local lock_timeout = '5s';

-- "sharma  clinic " is written "sharma clinic".
create function private.customer_name(p_name text) returns text language sql immutable set search_path = '' as $$
  select left(btrim(regexp_replace(coalesce(p_name, ''), '\s+', ' ', 'g')), 80)
$$;

create table public.customers (
  id         uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  name       text not null constraint customers_name check (char_length(btrim(name)) between 1 and 80),
  phone      text constraint customers_phone check (phone ~ '^[+0-9][0-9 ()./-]{4,24}$'),
  address    text constraint customers_address check (char_length(address) between 1 and 300),
  note       text constraint customers_note check (char_length(note) between 1 and 1000),
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint customers_id_company unique (id, company_id)
);
create unique index customers_once on public.customers (company_id, lower(name));
create index idx_customers_created_by on public.customers (created_by);

alter table public.customers enable row level security;
revoke all on public.customers from public, anon, authenticated;
grant select, insert, update, delete on public.customers to service_role;
create trigger trg_server_only before insert or update or delete on public.customers
  for each row execute function private.reject_client_writes();
create trigger trg_set_updated_at before update on public.customers
  for each row execute function private.set_updated_at();

-- As before, except that a function can put work under another name without it counting as changed: finished work
-- without a review is dated by updated_at.
create or replace function private.set_updated_at() returns trigger language plpgsql security invoker set search_path = '' as $$
begin
  if coalesce(current_setting('goalstrand.same_work', true), '') <> 'on' then new.updated_at := now(); end if;
  return new;
end $$;

alter table public.tasks add column customer_id uuid,
  add constraint tasks_customer_company_fkey foreign key (customer_id, company_id)
    references public.customers (id, company_id) on delete set null (customer_id);
alter table public.task_repeats add column customer_id uuid,
  add constraint task_repeats_customer_company_fkey foreign key (customer_id, company_id)
    references public.customers (id, company_id) on delete set null (customer_id);
create index idx_tasks_customer on public.tasks (customer_id, company_id) where customer_id is not null;
create index idx_task_repeats_customer on public.task_repeats (customer_id, company_id) where customer_id is not null;

create function private.link_customer() returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_name text := private.customer_name(new.customer);
begin
  if v_name = '' then
    new.customer := null;
    new.customer_id := null;
    return new;
  end if;
  insert into public.customers (company_id, name, created_by) values (new.company_id, v_name, new.created_by)
    on conflict (company_id, lower(name)) do nothing;
  select c.id, c.name into new.customer_id, new.customer from public.customers c
    where c.company_id = new.company_id and lower(c.name) = lower(v_name);
  return new;
end $$;
revoke all on function private.link_customer() from public, anon, authenticated;
revoke all on function private.customer_name(text) from public, anon, authenticated;

create trigger trg_link_customer before insert or update of customer on public.tasks
  for each row execute function private.link_customer();
create trigger trg_link_customer before insert or update of customer on public.task_repeats
  for each row execute function private.link_customer();

-- Work that is there already. The newest spelling of a name is the one kept.
set local goalstrand.same_work = 'on';
insert into public.customers (company_id, name, created_at)
select distinct on (company_id, lower(private.customer_name(customer))) company_id, private.customer_name(customer),
       min(created_at) over (partition by company_id, lower(private.customer_name(customer)))
from (select company_id, customer, created_at from public.tasks union all
      select company_id, customer, created_at from public.task_repeats) w
where private.customer_name(customer) <> ''
order by company_id, lower(private.customer_name(customer)), created_at desc;
update public.tasks set customer = customer where customer is not null;
update public.task_repeats set customer = customer where customer is not null;
set local goalstrand.same_work = 'off';

-- The server has checked who asks. A name another customer has is refused (23505); then they can be joined.
create function public.rename_customer(p_company uuid, p_customer uuid, p_name text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_old text;
  v_new text := private.customer_name(p_name);
begin
  select name into v_old from public.customers where id = p_customer and company_id = p_company for update;
  if v_old is null or v_old = v_new then return; end if;
  update public.customers set name = v_new where id = p_customer;
  perform set_config('goalstrand.same_work', 'on', true);
  update public.tasks set customer = v_new where customer_id = p_customer;
  update public.task_repeats set customer = v_new where customer_id = p_customer;
  perform set_config('goalstrand.same_work', 'off', true);
  -- The pages of a day are found by the name.
  begin
    update public.day_pages set customer = v_new
      where company_id = p_company and turned_off_at is null and lower(private.customer_name(customer)) = lower(v_old);
  exception when unique_violation then null; end;
end $$;

-- Two entries for one customer become one. What the one that stays does not have, it takes from the other.
create function public.join_customers(p_company uuid, p_from uuid, p_into uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  v_from public.customers;
  v_name text;
begin
  if p_from = p_into then return false; end if;
  perform 1 from public.customers where id in (p_from, p_into) and company_id = p_company order by id for update;
  select * into v_from from public.customers where id = p_from and company_id = p_company;
  select name into v_name from public.customers where id = p_into and company_id = p_company;
  if v_from.id is null or v_name is null then return false; end if;
  update public.customers set phone = coalesce(phone, v_from.phone), address = coalesce(address, v_from.address),
    note = case when note is null then v_from.note when v_from.note is null or char_length(note || v_from.note) > 990 then note else note || E'\n' || v_from.note end
    where id = p_into;
  perform set_config('goalstrand.same_work', 'on', true);
  update public.tasks set customer = v_name where customer_id = p_from;
  update public.task_repeats set customer = v_name where customer_id = p_from;
  perform set_config('goalstrand.same_work', 'off', true);
  begin
    update public.day_pages set customer = v_name
      where company_id = p_company and turned_off_at is null and lower(private.customer_name(customer)) = lower(v_from.name);
  exception when unique_violation then null; end;
  delete from public.customers where id = p_from;
  return true;
end $$;

create function public.customer_work(p_company uuid) returns table (customer_id uuid, open integer, done integer, last_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select t.customer_id, (count(*) filter (where t.status <> 'COMPLETED'))::int, (count(*) filter (where t.status = 'COMPLETED'))::int,
         max(coalesce(t.submitted_at, t.reviewed_at, case when t.status = 'COMPLETED' then t.updated_at else t.created_at end))
  from public.tasks t where t.company_id = p_company and t.customer_id is not null group by t.customer_id
$$;

revoke all on function public.rename_customer(uuid, uuid, text), public.join_customers(uuid, uuid, uuid), public.customer_work(uuid) from public, anon, authenticated;
grant execute on function public.rename_customer(uuid, uuid, text), public.join_customers(uuid, uuid, uuid), public.customer_work(uuid) to service_role;

commit;
