-- ============================================================
-- Phase 28 / 48: close a company (docs/close-company.md)
--
--   companies.status      gets a third value: CLOSED
--   companies.closed_at   when the owner closed it. Null for every other company.
--
--   close_company(company, user)    closes it now. Only an active owner can.
--   reopen_company(company, user)   opens it again within 30 days. Nothing was changed inside, so all of it is back.
--   erase_company(company)          after 30 days: deletes the company, and with it every row that belongs to it.
--                                   The server removes its files first (server/jobs/erase-companies.js).
--   close_account, erase_account    a closed company no longer keeps its owner from deleting the account
--   accept_invitation, private.company_role   treat a closed company like a suspended one
--
-- STATUS: APPLIED to the live database on 2026-12-26
--
-- Existing rows: unchanged. The server from before keeps working. Apply before deploying the server that uses it.
--
-- Rollback (open every closed company first, or decide about it; erased ones cannot come back):
--   drop function public.close_company(uuid, uuid), public.reopen_company(uuid, uuid), public.erase_company(uuid);
--   alter table public.companies drop constraint companies_closed_check, drop constraint companies_status_check,
--     drop column closed_at, add constraint companies_status_check check (status in ('ACTIVE', 'SUSPENDED'));
--   and close_account, erase_account from migration 47, accept_invitation and private.company_role from migration 2.
-- ============================================================
begin;
set local lock_timeout = '5s';

alter table public.companies
  add column closed_at timestamptz,
  drop constraint companies_status_check,
  add constraint companies_status_check check (status in ('ACTIVE', 'SUSPENDED', 'CLOSED')),
  add constraint companies_closed_check check ((status is not distinct from 'CLOSED') = (closed_at is not null));
create index idx_companies_closed on public.companies (closed_at) where closed_at is not null;

create function public.close_company(p_company uuid, p_user uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_company public.companies%rowtype;
begin
  select * into v_company from public.companies where id = p_company for update;
  if not found or not exists (select 1 from public.company_members
      where company_id = p_company and user_id = p_user and role = 'OWNER' and status = 'ACTIVE') then
    return jsonb_build_object('status', 'NOT_OWNER');
  end if;
  if v_company.status is distinct from 'ACTIVE' then return jsonb_build_object('status', 'NOT_OPEN'); end if;
  update public.companies set status = 'CLOSED', closed_at = now() where id = p_company;
  return jsonb_build_object('status', 'CLOSED', 'name', v_company.name);
end $$;

create function public.reopen_company(p_company uuid, p_user uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_company public.companies%rowtype;
  v_leaving record;
begin
  -- The same order of locks as hand_over_company: people first.
  perform 1 from public.profiles where id in (select user_id from public.company_members
    where company_id = p_company and role = 'OWNER') order by id for update;
  select * into v_company from public.companies where id = p_company for update;
  if not found or not exists (select 1 from public.company_members
      where company_id = p_company and user_id = p_user and role = 'OWNER' and status = 'ACTIVE') then
    return jsonb_build_object('status', 'NOT_OWNER');
  end if;
  if v_company.status is distinct from 'CLOSED' then return jsonb_build_object('status', 'NOT_CLOSED'); end if;
  if v_company.closed_at <= now() - interval '30 days' then return jsonb_build_object('status', 'TOO_LATE'); end if;

  -- A second owner who deleted their account in the meantime does not own an open company.
  for v_leaving in select m.id, m.user_id from public.company_members m join public.profiles p on p.id = m.user_id
      where m.company_id = p_company and m.role = 'OWNER' and m.user_id <> p_user and p.closing_at is not null loop
    update public.companies set owner_id = p_user where id = p_company and owner_id = v_leaving.user_id;
    perform set_config('goalstrand.hand_over', v_leaving.id::text, true);
    update public.company_members set role = 'ADMIN', status = 'INACTIVE' where id = v_leaving.id;
    perform set_config('goalstrand.hand_over', '', true);
  end loop;
  -- Or whose account is gone altogether, with the membership.
  update public.companies set owner_id = p_user where id = p_company and not exists (select 1 from public.company_members m
    where m.company_id = p_company and m.user_id = owner_id and m.role = 'OWNER' and m.status = 'ACTIVE');

  update public.companies set status = 'ACTIVE', closed_at = null where id = p_company;
  return jsonb_build_object('status', 'OPEN', 'name', v_company.name);
end $$;

create function public.erase_company(p_company uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.companies where id = p_company and status = 'CLOSED' and closed_at <= now() - interval '30 days';
  return found;
end $$;

-- As in migration 47, but closed companies do not count, and stay with their owner.
create or replace function public.close_account(p_user uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_person  public.profiles%rowtype;
  v_names   jsonb;
  v_members uuid[];
  v_groups  jsonb;
  v_left    jsonb;
begin
  select * into v_person from public.profiles where id = p_user for update;
  if not found then return jsonb_build_object('status', 'NOT_FOUND'); end if;
  if v_person.closing_at is not null then return jsonb_build_object('status', 'CLOSING'); end if;
  if v_person.system_role = 'SUPER_ADMIN' then return jsonb_build_object('status', 'SUPER_ADMIN'); end if;
  perform 1 from public.company_members where user_id = p_user for update;

  select jsonb_agg(c.name order by c.name) into v_names from public.companies c
    where c.closed_at is null and (c.owner_id = p_user or exists (select 1 from public.company_members m
      where m.company_id = c.id and m.user_id = p_user and m.role = 'OWNER' and m.status = 'ACTIVE'));
  if v_names is not null then return jsonb_build_object('status', 'OWNER', 'companies', v_names); end if;

  -- Whoever still is an owner here owns a closed company.
  select array_agg(id) into v_members from public.company_members where user_id = p_user and status = 'ACTIVE' and role <> 'OWNER';
  v_members := coalesce(v_members, '{}');
  -- Leaving a company takes a person out of its groups, so remember those first.
  select coalesce(jsonb_agg(to_jsonb(g)), '[]') into v_groups from public.chat_members g where g.user_id = p_user;

  -- Open work shows up at once as work that needs someone else.
  update public.tasks t set stuck_reason = 'OTHER', stuck_note = 'Needs a new person', stuck_at = now()
    from public.company_members m
    where m.id = any (v_members) and t.company_id = m.company_id and t.assigned_to = p_user
      and t.status in ('TODO', 'IN_PROGRESS') and t.stuck_reason is null;
  select coalesce(jsonb_agg(jsonb_build_object('id', m.company_id, 'tasks', (select count(*) from public.tasks t
      where t.company_id = m.company_id and t.assigned_to = p_user and t.status in ('TODO', 'IN_PROGRESS')))), '[]')
    into v_left from public.company_members m join public.companies c on c.id = m.company_id and c.closed_at is null
    where m.id = any (v_members);

  update public.company_members set status = 'INACTIVE' where id = any (v_members);
  delete from public.join_requests where user_id = p_user and status = 'PENDING';
  delete from public.push_subscriptions where user_id = p_user;
  update public.profiles set closing_at = now(), name = v_person.name || ' (left)',
      closing = jsonb_build_object('name', v_person.name, 'members', to_jsonb(v_members), 'groups', v_groups)
    where id = p_user;
  delete from auth.sessions where user_id = p_user; -- signed out everywhere
  return jsonb_build_object('status', 'CLOSED', 'name', v_person.name, 'companies', v_left);
end $$;

-- As before otherwise. The text of the functions is changed in place, and it is an error when that finds nothing.
do $$
declare
  v_change record;
  v_old    text;
  v_new    text;
begin
  for v_change in select * from (values
    ('public.erase_account(uuid)', 'companies where owner_id = p_user)', 'companies where owner_id = p_user and closed_at is null)'),
    ('public.erase_account(uuid)', 'company_members where user_id = p_user and role = ''OWNER'')',
      'company_members m join public.companies c on c.id = m.company_id and c.closed_at is null where m.user_id = p_user and m.role = ''OWNER'')'),
    ('public.accept_invitation(text, uuid)', 'status is distinct from ''SUSPENDED''', 'status is distinct from ''SUSPENDED'' and closed_at is null'),
    ('private.company_role(uuid)', 'c.status is distinct from ''SUSPENDED''', 'c.status is distinct from ''SUSPENDED'' and c.closed_at is null')
  ) as t (fn, before, after) loop
    v_old := pg_get_functiondef(v_change.fn::regprocedure);
    v_new := replace(v_old, v_change.before, v_change.after);
    if v_new = v_old then raise exception '% has changed: %', v_change.fn, v_change.before; end if;
    execute v_new;
  end loop;
end $$;

revoke all on function public.close_company(uuid, uuid), public.reopen_company(uuid, uuid), public.erase_company(uuid)
  from public, anon, authenticated;
grant execute on function public.close_company(uuid, uuid), public.reopen_company(uuid, uuid), public.erase_company(uuid)
  to service_role;

commit;
