-- ============================================================
-- Phase 3 / 14: OKR key results, check-ins and the single progress formula (stage P3-2)
-- STATUS: NOT APPLIED. Written for review. Apply only when the owner names this file.
--
-- Adds two EMPTY tables and two read-only views. It changes no existing table, policy or row.
--   public.key_results         measurable result under an objective (NUMERIC, PERCENT or BINARY)
--   public.okr_checkins        append-only history of values reported for a key result
--   public.key_result_progress view: progress of each key result
--   public.objective_progress  view: progress, elapsed time and health of each objective
-- Depends on migration 13 (okr_cycles, objectives).
--
-- Same model as every other table: RLS on, no client privileges, inert SELECT policy for company
-- members, trg_server_only, updated_at trigger, every foreign key indexed, company_id on every row.
--
-- THE FORMULA (decisions D5 to D8, D10) lives only in the two views, so it cannot drift:
--   achieved_pct  = (current - start) / (target - start) * 100        (below 0 or above 100 is possible)
--   progress_pct  = achieved_pct clamped to 0..100                    (what the bar shows)
--   objective progress_pct = weighted average of its key results' progress_pct (weight default 1);
--                            0 when it has no key results. Child objectives do NOT change it.
--   elapsed_pct   = share of the cycle's dates that has passed, clamped to 0..100
--   derived health = ON_TRACK  when progress_pct >= elapsed_pct - 10
--                    AT_RISK   when progress_pct >= elapsed_pct - 25
--                    OFF_TRACK otherwise; NULL when the objective has no key results
--   health        = health_override when set, else the derived value
-- The 10 and 25 point margins are my assumption (D10 only says "progress against elapsed time").
-- They are in this one view; change them there. Decreasing targets work (start 8, target 4).
--
-- Rules enforced here (the rest, such as roles and closed cycles, stay in the server, as in 13):
--   * target <> start; PERCENT stays within 0..100; BINARY is start 0, target 1, current 0 or 1
--   * weight above 0 up to 100; at most 10 key results per objective (D4), race-safe
--   * company, objective and type of a key result cannot change after creation
--   * the objective and the owner belong to the same company; the owner is an active member
--   * a check-in's value must suit the key result's type; its author is an active member
--   * check-ins can never be edited (append only); the API offers no delete either
--   * inserting a check-in sets key_results.current_value to that value in the same transaction,
--     so the two cannot drift
--   * a key result with check-ins, or an objective with key results, cannot be deleted from under
--     its history (NO ACTION foreign keys). Deleting a whole company still works.
--
-- Rollback (all four are empty when this is applied):
--   drop view public.objective_progress;
--   drop view public.key_result_progress;
--   drop table public.okr_checkins;
--   drop table public.key_results;
--   drop function private.validate_key_result();
--   drop function private.validate_checkin();
--   drop function private.apply_checkin();
--   drop function private.reject_checkin_update();
-- ============================================================
begin;

create table public.key_results (
  id            uuid primary key default gen_random_uuid(),
  company_id    uuid not null references public.companies(id) on delete cascade,
  objective_id  uuid not null references public.objectives(id),
  owner_id      uuid references public.profiles(id) on delete set null,
  title         text not null,
  type          text not null,
  start_value   numeric(18,4) not null default 0,
  target_value  numeric(18,4) not null,
  current_value numeric(18,4) not null,
  unit          text,
  weight        numeric(8,2) not null default 1,
  due_date      date,
  created_by    uuid references public.profiles(id) on delete set null,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  constraint key_results_title_len check (char_length(btrim(title)) between 1 and 200),
  constraint key_results_unit_len  check (unit is null or char_length(unit) <= 20),
  constraint key_results_type      check (type in ('NUMERIC', 'PERCENT', 'BINARY')),
  constraint key_results_weight    check (weight > 0 and weight <= 100),
  constraint key_results_distinct  check (target_value <> start_value),
  constraint key_results_magnitude check (abs(start_value) <= 1000000000 and abs(target_value) <= 1000000000
                                          and abs(current_value) <= 1000000000),
  constraint key_results_type_values check (
       (type = 'NUMERIC')
    or (type = 'PERCENT' and start_value between 0 and 100 and target_value between 0 and 100
                         and current_value between 0 and 100)
    or (type = 'BINARY'  and start_value = 0 and target_value = 1 and current_value in (0, 1)))
);

create table public.okr_checkins (
  id            uuid primary key default gen_random_uuid(),
  company_id    uuid not null references public.companies(id) on delete cascade,
  key_result_id uuid not null references public.key_results(id),
  user_id       uuid references public.profiles(id) on delete set null,
  value         numeric(18,4) not null,
  note          text,
  confidence    text,
  created_at    timestamptz not null default now(),
  constraint okr_checkins_note_len   check (note is null or char_length(note) <= 2000),
  constraint okr_checkins_confidence check (confidence is null or confidence in ('ON_TRACK', 'AT_RISK', 'OFF_TRACK')),
  constraint okr_checkins_magnitude  check (abs(value) <= 1000000000)
);

create index idx_key_results_company_id    on public.key_results (company_id);
create index idx_key_results_objective_id  on public.key_results (objective_id);
create index idx_key_results_owner_id      on public.key_results (owner_id) where owner_id is not null;
create index idx_key_results_created_by    on public.key_results (created_by) where created_by is not null;
create index idx_okr_checkins_key_result   on public.okr_checkins (key_result_id, created_at desc);
create index idx_okr_checkins_company_id   on public.okr_checkins (company_id);
create index idx_okr_checkins_user_id      on public.okr_checkins (user_id) where user_id is not null;

-- ---- key result integrity -------------------------------------------------------------
create or replace function private.validate_key_result()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_obj_company uuid;
  v_count       int;
begin
  if tg_op = 'UPDATE' then
    if new.company_id   is distinct from old.company_id   then raise exception 'key result company cannot be changed'   using errcode = '23514'; end if;
    if new.objective_id is distinct from old.objective_id then raise exception 'key result objective cannot be changed' using errcode = '23514'; end if;
    if new.type         is distinct from old.type         then raise exception 'key result type cannot be changed'      using errcode = '23514'; end if;
  else
    -- Serialise concurrent inserts for one objective so the cap cannot be beaten by a race.
    perform 1 from public.objectives where id = new.objective_id for update;
    select count(*) into v_count from public.key_results where objective_id = new.objective_id;
    if v_count >= 10 then
      raise exception 'an objective can have at most 10 key results' using errcode = '23514';
    end if;
    if new.current_value is null then new.current_value := new.start_value; end if;
  end if;

  select company_id into v_obj_company from public.objectives where id = new.objective_id;
  if v_obj_company is distinct from new.company_id then
    raise exception 'objective belongs to another company' using errcode = '23514';
  end if;

  if new.owner_id is not null and (tg_op = 'INSERT' or new.owner_id is distinct from old.owner_id) then
    if not exists (select 1 from public.company_members m
                   where m.company_id = new.company_id and m.user_id = new.owner_id and m.status = 'ACTIVE') then
      raise exception 'owner is not an active member of the company' using errcode = '23514';
    end if;
  end if;
  return new;
end;
$$;

-- ---- check-in integrity ---------------------------------------------------------------
create or replace function private.validate_checkin()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_kr record;
begin
  select company_id, type into v_kr from public.key_results where id = new.key_result_id;
  if not found then
    raise exception 'key result not found' using errcode = '23503';
  end if;
  if v_kr.company_id is distinct from new.company_id then
    raise exception 'key result belongs to another company' using errcode = '23514';
  end if;
  if v_kr.type = 'PERCENT' and (new.value < 0 or new.value > 100) then
    raise exception 'a percentage check-in must be between 0 and 100' using errcode = '23514';
  end if;
  if v_kr.type = 'BINARY' and new.value not in (0, 1) then
    raise exception 'a done/not-done check-in must be 0 or 1' using errcode = '23514';
  end if;
  if new.user_id is not null and not exists (
       select 1 from public.company_members m
       where m.company_id = new.company_id and m.user_id = new.user_id and m.status = 'ACTIVE') then
    raise exception 'author is not an active member of the company' using errcode = '23514';
  end if;
  return new;
end;
$$;

create or replace function private.apply_checkin()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.key_results set current_value = new.value where id = new.key_result_id;
  return null;
end;
$$;

create or replace function private.reject_checkin_update()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception 'check-ins are append-only' using errcode = '23514';
end;
$$;

revoke all on function private.validate_key_result()  from public, anon, authenticated;
revoke all on function private.validate_checkin()     from public, anon, authenticated;
revoke all on function private.apply_checkin()        from public, anon, authenticated;
revoke all on function private.reject_checkin_update() from public, anon, authenticated;

create trigger trg_validate_key_result before insert or update on public.key_results
  for each row execute function private.validate_key_result();
create trigger trg_validate_checkin before insert on public.okr_checkins
  for each row execute function private.validate_checkin();
create trigger trg_apply_checkin after insert on public.okr_checkins
  for each row execute function private.apply_checkin();
create trigger trg_checkin_append_only before update on public.okr_checkins
  for each row execute function private.reject_checkin_update();

create trigger trg_set_updated_at before update on public.key_results
  for each row execute function private.set_updated_at();

-- ---- access: same model as every other table ------------------------------------------
alter table public.key_results enable row level security;
alter table public.okr_checkins enable row level security;

revoke all on public.key_results from anon, authenticated;
revoke all on public.okr_checkins from anon, authenticated;
grant  all on public.key_results to service_role;
grant  all on public.okr_checkins to service_role;

create policy p3_key_results_select on public.key_results
  for select to authenticated using (private.is_company_member(company_id));
create policy p3_okr_checkins_select on public.okr_checkins
  for select to authenticated using (private.is_company_member(company_id));

create trigger trg_server_only before insert or update or delete on public.key_results
  for each row execute function private.reject_client_writes();
create trigger trg_server_only before insert or update or delete on public.okr_checkins
  for each row execute function private.reject_client_writes();

-- ---- the single progress formula (views; server reads them with the service role) ------
create view public.key_result_progress with (security_invoker = true) as
select
  kr.id            as key_result_id,
  kr.objective_id,
  kr.company_id,
  kr.weight,
  round((kr.current_value - kr.start_value) / (kr.target_value - kr.start_value) * 100, 2) as achieved_pct,
  round(greatest(0, least(100,
        (kr.current_value - kr.start_value) / (kr.target_value - kr.start_value) * 100)), 2) as progress_pct
from public.key_results kr;

create view public.objective_progress with (security_invoker = true) as
with agg as (
  select p.objective_id,
         count(*)                         as key_result_count,
         sum(p.weight)                    as weight_sum,
         sum(p.weight * p.progress_pct)   as weighted_progress
  from public.key_result_progress p
  group by p.objective_id
),
base as (
  select o.id as objective_id,
         o.company_id,
         o.cycle_id,
         o.health_override,
         coalesce(a.key_result_count, 0) as key_result_count,
         case when coalesce(a.weight_sum, 0) > 0 then round(a.weighted_progress / a.weight_sum, 2) else 0 end as progress_pct,
         round(greatest(0, least(1,
               (current_date - c.start_date)::numeric / nullif(c.end_date - c.start_date, 0))) * 100, 2) as elapsed_pct
  from public.objectives o
  join public.okr_cycles c on c.id = o.cycle_id
  left join agg a on a.objective_id = o.id
)
select
  b.objective_id,
  b.company_id,
  b.cycle_id,
  b.key_result_count,
  b.progress_pct,
  b.elapsed_pct,
  case when b.key_result_count = 0 then null
       when b.progress_pct >= b.elapsed_pct - 10 then 'ON_TRACK'
       when b.progress_pct >= b.elapsed_pct - 25 then 'AT_RISK'
       else 'OFF_TRACK' end as derived_health,
  coalesce(b.health_override,
           case when b.key_result_count = 0 then null
                when b.progress_pct >= b.elapsed_pct - 10 then 'ON_TRACK'
                when b.progress_pct >= b.elapsed_pct - 25 then 'AT_RISK'
                else 'OFF_TRACK' end) as health
from base b;

revoke all on public.key_result_progress from public, anon, authenticated;
revoke all on public.objective_progress  from public, anon, authenticated;
grant select on public.key_result_progress to service_role;
grant select on public.objective_progress  to service_role;

commit;
