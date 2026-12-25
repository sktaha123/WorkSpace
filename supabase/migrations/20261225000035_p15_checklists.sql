-- ============================================================
-- Phase 15 / 35: checklists
-- STATUS: APPLIED to the live database on 2026-12-25
--
--   public.checklists              steps written once, to put on many tasks (docs/checklists.md). A task gets its own copy.
--   subtasks.done_at, done_by      when a step was ticked, and by whom. Null for steps ticked before this, and for
--                                  those that were closed because the task was marked done
--
-- "All steps must be ticked" is a task rule like the photo: tasks.permissions.requires_steps. No column.
-- Existing rows: unchanged. Apply before deploying the server that uses it.
--
-- Rollback:
--   drop table public.checklists;
--   alter table public.subtasks drop column done_at, drop column done_by;
-- ============================================================
begin;

create table public.checklists (
  id         uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  name       text not null constraint checklists_name_check check (char_length(name) between 1 and 80),
  steps      text[] not null constraint checklists_steps_check check (cardinality(steps) between 1 and 30),
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index idx_checklists_company_id on public.checklists (company_id);
create index idx_checklists_created_by on public.checklists (created_by);

alter table public.checklists enable row level security;
revoke all on public.checklists from public, anon, authenticated;
grant select, insert, update, delete on public.checklists to service_role;

create trigger trg_server_only before insert or update or delete on public.checklists
  for each row execute function private.reject_client_writes();

alter table public.subtasks
  add column done_at timestamptz,
  add column done_by uuid references public.profiles(id) on delete set null;
create index idx_subtasks_done_by on public.subtasks (done_by);

commit;
