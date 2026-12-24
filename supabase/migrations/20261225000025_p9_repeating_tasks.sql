-- ============================================================
-- Phase 9 / 25: repeating tasks
-- STATUS: APPLIED to the live database on 2026-12-24
--
--   public.task_repeats   what repeats, for whom and when the next one is due (docs/repeating-tasks.md)
--   tasks.repeat_id       the repeat a task came from. Null for every other task
--   tasks.repeat_on       the due day it was made for. With repeat_id unique, so no day is made twice
--
-- Existing rows: unchanged. No new timer: the one of migration 20 already wakes the server every morning.
--
-- Apply before deploying the server that uses it.
--
-- Rollback (tasks already made stay, as ordinary tasks):
--   alter table public.tasks drop column repeat_id, drop column repeat_on;
--   drop table public.task_repeats;
-- ============================================================
begin;

create table public.task_repeats (
  id            uuid primary key default gen_random_uuid(),
  company_id    uuid not null references public.companies(id) on delete cascade,
  project_id    uuid not null,
  objective_id  uuid,
  title         text not null,
  description   text,
  priority      text not null default 'medium',
  effort_points integer not null default 1,
  permissions   jsonb not null default '{}'::jsonb,
  assigned_to   uuid references public.profiles(id) on delete set null,
  created_by    uuid references public.profiles(id) on delete set null,
  frequency     text not null,
  weekdays      smallint[],          -- 1 Monday to 7 Sunday, for WEEK
  month_day     smallint,            -- for MONTH; a shorter month uses its last day
  next_due      date not null,       -- the due day of the next task
  next_on       date not null,       -- the day that task appears
  paused        boolean not null default false,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  constraint task_repeats_id_company_key unique (id, company_id),
  constraint task_repeats_project_fkey foreign key (project_id, company_id)
    references public.projects (id, company_id) on delete cascade,
  constraint task_repeats_objective_fkey foreign key (objective_id, company_id)
    references public.objectives (id, company_id) on delete set null (objective_id),
  constraint task_repeats_priority_check check (priority in ('critical', 'high', 'medium', 'low')),
  constraint task_repeats_effort_check check (effort_points between 1 and 5),
  constraint task_repeats_schedule_check check (
    (frequency = 'WEEK' and month_day is null and coalesce(cardinality(weekdays), 0) between 1 and 7
      and weekdays <@ array[1, 2, 3, 4, 5, 6, 7]::smallint[])
    or (frequency = 'MONTH' and weekdays is null and month_day is not null and month_day between 1 and 31)
  )
);
create index idx_task_repeats_company_id   on public.task_repeats (company_id);
create index idx_task_repeats_project_id   on public.task_repeats (project_id);
create index idx_task_repeats_objective_id on public.task_repeats (objective_id) where objective_id is not null;
create index idx_task_repeats_assigned_to  on public.task_repeats (assigned_to);
create index idx_task_repeats_created_by   on public.task_repeats (created_by);
create index idx_task_repeats_next_on      on public.task_repeats (next_on) where not paused;

alter table public.task_repeats enable row level security;
revoke all on public.task_repeats from public, anon, authenticated;
grant select, insert, update, delete on public.task_repeats to service_role;

create trigger trg_server_only before insert or update or delete on public.task_repeats
  for each row execute function private.reject_client_writes();
create trigger trg_set_updated_at before update on public.task_repeats
  for each row execute function private.set_updated_at();

alter table public.tasks
  add column repeat_id uuid,
  add column repeat_on date,
  add constraint tasks_repeat_company_fkey foreign key (repeat_id, company_id)
    references public.task_repeats (id, company_id) on delete set null (repeat_id);
create unique index tasks_repeat_once on public.tasks (repeat_id, repeat_on);

commit;
