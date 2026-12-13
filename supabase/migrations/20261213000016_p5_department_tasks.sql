-- ============================================================
-- Phase 5 / 16: department tasks and subtask review (stage 5-2b)
-- STATUS: NOT APPLIED. Review first, take a backup (docs/backup-and-restore.md), then run it
-- before deploying the 5-2b server code. Plan: docs/phase-5-2-department-managers.md.
--
-- Effect:
--   tasks      + department_id, team_mode (both null on every existing row)
--   departments  unique (id, company_id), the target of the new cross-company foreign key
--   subtasks   status may also be 'REVIEW'; + reviewed_by, reviewed_at, review_note
-- Changes and deletes no rows. The current server never writes the new values, so it keeps working.
-- Row-level security is unchanged: the server enforces the department rules.
--
-- The foreign key has no "on delete" action on purpose: a department that still has tasks cannot
-- be deleted. (Deleting a whole company still works: its tasks are removed in the same statement.)
--
-- Rollback. This DISCARDS department assignments and review notes made after the migration:
--   begin;
--   update public.subtasks set status = 'IN_PROGRESS' where status = 'REVIEW';
--   alter table public.subtasks
--     drop constraint subtasks_status_check,
--     add constraint subtasks_status_check check (status in ('TODO', 'IN_PROGRESS', 'COMPLETED')),
--     drop column reviewed_by, drop column reviewed_at, drop column review_note;
--   alter table public.tasks
--     drop constraint tasks_department_company_fkey,
--     drop constraint tasks_department_mode_check,
--     drop column department_id, drop column team_mode;
--   alter table public.departments drop constraint departments_id_company_key;
--   commit;
-- ============================================================
begin;

alter table public.departments
  add constraint departments_id_company_key unique (id, company_id);

alter table public.tasks
  add column department_id uuid,
  add column team_mode text,
  -- Either an ordinary task (neither set) or a department task (both set).
  add constraint tasks_department_mode_check check (
    (department_id is null and team_mode is null)
    or (department_id is not null and team_mode is not null and team_mode in ('MANAGER_LEADS', 'TEAM_SHARES'))
  ),
  add constraint tasks_department_company_fkey
    foreign key (department_id, company_id) references public.departments (id, company_id);

create index idx_tasks_department_id on public.tasks (department_id) where department_id is not null;

alter table public.subtasks
  drop constraint subtasks_status_check,
  add constraint subtasks_status_check check (status in ('TODO', 'IN_PROGRESS', 'REVIEW', 'COMPLETED')),
  add column reviewed_by uuid references auth.users (id) on delete set null,
  add column reviewed_at timestamptz,
  add column review_note text constraint subtasks_review_note_length check (char_length(review_note) <= 1000);

commit;
