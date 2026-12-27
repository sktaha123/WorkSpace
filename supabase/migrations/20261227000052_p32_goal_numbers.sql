-- ============================================================
-- Phase 32 / 52: goals that fill themselves (docs/goals.md)
--
--   objectives      a goal has its own time: it repeats every week, month or quarter, or has a first and a last day.
--                   A goal made before this keeps its cycle, whose dates it uses.
--   key_results     aim: reach a number, or stay at least / at most at one. source: where the number comes from.
--                   past_targets: what the target was in earlier periods of a repeating goal.
--   goal_shares     who adds to a number, and how much of the target is theirs
--   goal_entries    amounts people add, such as a sale
--   goal_numbers()  everything the server needs to work out where goals stand, in one question
--   companies.business   what the company does, which chooses its ready-made goals and checklists
--
-- STATUS: APPLIED to the live database on 2026-12-27
--
-- Existing rows keep their meaning. The server before this one keeps working with it.
-- Apply before deploying the server that uses it.
--
-- Rollback (only while no goal without a cycle exists):
--   drop function public.goal_numbers(uuid, date, text[]); drop table public.goal_entries, public.goal_shares;
--   alter table public.companies drop column business;
--   alter table public.key_results drop column aim, drop column source, drop column task_word, drop column past_targets;
--   alter table public.key_results add constraint key_results_distinct check (target_value <> start_value);
--   alter table public.objectives drop column start_date, drop column end_date, drop column repeats;
--   alter table public.objectives alter column cycle_id set not null;
--   and private.validate_objective() and public.key_result_progress as in migrations 13 and 14.
-- ============================================================
begin;
set local lock_timeout = '5s';

alter table public.companies add column business text
  constraint companies_business_known check (business in ('SALON', 'REAL_ESTATE', 'REPAIR', 'SHOP', 'TEAM', 'OTHER'));

alter table public.objectives
  add column start_date date,
  add column end_date date,
  add column repeats text constraint objectives_repeats check (repeats in ('WEEK', 'MONTH', 'QUARTER')),
  add constraint objectives_dates check (end_date is null or start_date is not null and end_date >= start_date),
  add constraint objectives_time check (
       cycle_id is not null
    or repeats is not null and start_date is not null and end_date is null
    or repeats is null and end_date is not null);
alter table public.objectives alter column cycle_id drop not null;

alter table public.key_results
  add column aim text not null default 'REACH' constraint key_results_aim check (aim in ('REACH', 'AT_LEAST', 'AT_MOST')),
  add column source text not null default 'CHECKIN'
    constraint key_results_source check (source in ('CHECKIN', 'ENTRIES', 'TASKS_DONE', 'ON_TIME', 'FIRST_TIME', 'HAPPY', 'COMPLAINTS', 'WORK')),
  add column task_word text constraint key_results_task_word check (char_length(btrim(task_word)) between 1 and 40),
  add column past_targets jsonb not null default '[]'::jsonb constraint key_results_past_targets check (jsonb_typeof(past_targets) = 'array');
-- "At most 0 complaints" starts where it wants to stay.
alter table public.key_results drop constraint key_results_distinct;
alter table public.key_results add constraint key_results_distinct check (aim <> 'REACH' or target_value <> start_value);

-- The older server still reads this. A number to stay at has no way from start to target.
create or replace view public.key_result_progress with (security_invoker = true) as
select
  kr.id            as key_result_id,
  kr.objective_id,
  kr.company_id,
  kr.weight,
  round((kr.current_value - kr.start_value) / nullif(kr.target_value - kr.start_value, 0) * 100, 2) as achieved_pct,
  round(greatest(0, least(100,
        (kr.current_value - kr.start_value) / nullif(kr.target_value - kr.start_value, 0) * 100)), 2) as progress_pct
from public.key_results kr;

create table public.goal_shares (
  id            uuid primary key default gen_random_uuid(),
  company_id    uuid not null references public.companies(id) on delete cascade,
  key_result_id uuid not null references public.key_results(id) on delete cascade,
  user_id       uuid not null references public.profiles(id) on delete cascade,
  target        numeric(18,4) constraint goal_shares_target check (target > 0 and target <= 1000000000), -- null: adds to it without a number of their own
  created_at    timestamptz not null default now(),
  constraint goal_shares_once unique (key_result_id, user_id)
);
create index idx_goal_shares_company on public.goal_shares (company_id);
create index idx_goal_shares_user on public.goal_shares (user_id);

create table public.goal_entries (
  id            uuid primary key default gen_random_uuid(),
  company_id    uuid not null references public.companies(id) on delete cascade,
  key_result_id uuid not null references public.key_results(id) on delete cascade,
  user_id       uuid references public.profiles(id) on delete set null, -- whose amount it is
  day           date not null,
  amount        numeric(18,4) not null constraint goal_entries_amount check (amount <> 0 and abs(amount) <= 1000000000),
  note          text constraint goal_entries_note check (char_length(note) <= 200),
  created_by    uuid references public.profiles(id) on delete set null,
  created_at    timestamptz not null default now()
);
create index idx_goal_entries_company_day on public.goal_entries (company_id, day);
create index idx_goal_entries_key_result on public.goal_entries (key_result_id, day desc);
create index idx_goal_entries_user on public.goal_entries (user_id);
create index idx_goal_entries_created_by on public.goal_entries (created_by);

alter table public.goal_shares enable row level security;
alter table public.goal_entries enable row level security;
revoke all on public.goal_shares, public.goal_entries from public, anon, authenticated;
grant select, insert, update, delete on public.goal_shares, public.goal_entries to service_role;
create trigger trg_server_only before insert or update or delete on public.goal_shares
  for each row execute function private.reject_client_writes();
create trigger trg_server_only before insert or update or delete on public.goal_entries
  for each row execute function private.reject_client_writes();

-- As in migration 13, except that a goal may have no cycle, and that it can then support any goal above it.
create or replace function private.validate_objective()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_cycle_company uuid;
  v_dept_company  uuid;
  v_parent        record;
  v_rank_self     int;
  v_rank_parent   int;
begin
  if tg_op = 'UPDATE' then
    if new.company_id is distinct from old.company_id then
      raise exception 'objective company cannot be changed' using errcode = '23514';
    end if;
    -- A goal may leave its cycle for dates of its own, never move to another one.
    if new.cycle_id is distinct from old.cycle_id and new.cycle_id is not null then
      raise exception 'objective cycle cannot be changed' using errcode = '23514';
    end if;
    if new.level is distinct from old.level then
      raise exception 'objective level cannot be changed' using errcode = '23514';
    end if;
  end if;

  if new.cycle_id is not null then
    select company_id into v_cycle_company from public.okr_cycles where id = new.cycle_id;
    if v_cycle_company is distinct from new.company_id then
      raise exception 'cycle belongs to another company' using errcode = '23514';
    end if;
  end if;

  if new.department_id is not null then
    select company_id into v_dept_company from public.departments where id = new.department_id;
    if v_dept_company is distinct from new.company_id then
      raise exception 'department belongs to another company' using errcode = '23514';
    end if;
  end if;

  if new.owner_id is not null and (tg_op = 'INSERT' or new.owner_id is distinct from old.owner_id) then
    if not exists (select 1 from public.company_members m
                   where m.company_id = new.company_id and m.user_id = new.owner_id and m.status = 'ACTIVE') then
      raise exception 'owner is not an active member of the company' using errcode = '23514';
    end if;
  end if;

  if new.parent_id is not null then
    select company_id, cycle_id, level into v_parent from public.objectives where id = new.parent_id;
    if not found then
      raise exception 'parent objective not found' using errcode = '23503';
    end if;
    if v_parent.company_id is distinct from new.company_id then
      raise exception 'parent belongs to another company' using errcode = '23514';
    end if;
    if new.cycle_id is not null and v_parent.cycle_id is not null and v_parent.cycle_id <> new.cycle_id then
      raise exception 'parent is in a different cycle' using errcode = '23514';
    end if;
    v_rank_self   := case new.level when 'COMPANY' then 1 when 'DEPARTMENT' then 2 else 3 end;
    v_rank_parent := case v_parent.level when 'COMPANY' then 1 when 'DEPARTMENT' then 2 else 3 end;
    if v_rank_parent >= v_rank_self then
      raise exception 'parent must be at a higher level than the objective' using errcode = '23514';
    end if;
  end if;

  return new;
end;
$$;
revoke all on function private.validate_objective() from public, anon, authenticated;

-- Sums per day and person since p_from (days in India). p_words: '' for all tasks, or a word of the task's name.
-- A task counts on the day it was approved, for whoever did it, as in Reports.
create function public.goal_numbers(p_company uuid, p_from date, p_words text[])
returns jsonb
language sql
stable
set search_path = ''
as $$
  with done as (
    select t.title, t.assigned_to as person, coalesce(t.rejection_count, 0) as sent_back,
           (coalesce(t.reviewed_at, t.updated_at) at time zone 'Asia/Kolkata')::date as day,
           (t.deadline at time zone 'UTC')::date as due,
           (coalesce(t.submitted_at, t.reviewed_at, t.updated_at) at time zone 'Asia/Kolkata')::date as sent
    from public.tasks t
    where t.company_id = p_company and t.status = 'COMPLETED' and coalesce(t.reviewed_at, t.updated_at) >= p_from - 1
  ), answers as (
    select r.answer, t.assigned_to as person, (r.answered_at at time zone 'Asia/Kolkata')::date as day,
           row_number() over (partition by r.task_id order by r.answered_at desc) as newest
    from public.receipts r join public.tasks t on t.id = r.task_id
    where r.company_id = p_company and r.answered_at >= p_from - 1
  )
  select jsonb_build_object(
    'tasks', (select coalesce(jsonb_agg(x), '[]') from (
      select w.word, d.day, d.person, count(*) as done, count(d.due) as dated,
             count(*) filter (where d.sent <= d.due) as on_time, count(*) filter (where d.sent_back = 0) as first_time
      from done d join unnest(p_words) as w(word) on w.word = '' or strpos(lower(d.title), lower(w.word)) > 0
      where d.day >= p_from group by 1, 2, 3) x),
    'answers', (select coalesce(jsonb_agg(x), '[]') from (
      select a.day, a.person, count(*) filter (where a.answer = 'GOOD' and a.newest = 1) as good,
             count(*) filter (where a.newest = 1) as answered, count(*) filter (where a.answer = 'WRONG') as wrong
      from answers a where a.day >= p_from group by 1, 2) x),
    'entries', (select coalesce(jsonb_agg(x), '[]') from (
      select e.key_result_id as kr, e.day, e.user_id as person, sum(e.amount) as amount
      from public.goal_entries e where e.company_id = p_company and e.day >= p_from group by 1, 2, 3) x),
    'checkins', (select coalesce(jsonb_agg(x), '[]') from (
      select distinct on (c.key_result_id, 2) c.key_result_id as kr, (c.created_at at time zone 'Asia/Kolkata')::date as day, c.value
      from public.okr_checkins c where c.company_id = p_company and c.created_at >= p_from - 1
      order by c.key_result_id, 2, c.created_at desc) x),
    'work', (select coalesce(jsonb_agg(x), '[]') from (
      select coalesce(t.objective_id, p.objective_id) as goal, count(*) as total, count(*) filter (where t.status = 'COMPLETED') as done
      from public.tasks t left join public.projects p on p.id = t.project_id
      where t.company_id = p_company and coalesce(t.objective_id, p.objective_id) is not null group by 1) x)
  )
$$;
revoke all on function public.goal_numbers(uuid, date, text[]) from public, anon, authenticated;
grant execute on function public.goal_numbers(uuid, date, text[]) to service_role;
commit;
