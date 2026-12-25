-- ============================================================
-- Phase 12 / 31: who a task is for, and tasks without a project
-- STATUS: APPLIED to the live database on 2026-12-25
--
--   tasks.customer, task_repeats.customer   the customer's name, as on receipts (docs/creating-tasks.md)
--   task_repeats.project_id                 may be empty, as tasks.project_id already may
--
-- Adds only: existing rows stay as they are, and the server from before keeps working.
--
-- Rollback (only while no repeat is without a project):
--   alter table public.task_repeats alter column project_id set not null;
--   alter table public.task_repeats drop column customer;
--   alter table public.tasks drop column customer;
-- ============================================================
begin;
set local lock_timeout = '5s';

alter table public.tasks add column customer text
  constraint tasks_customer_check check (char_length(customer) between 1 and 80);
alter table public.task_repeats add column customer text
  constraint task_repeats_customer_check check (char_length(customer) between 1 and 80);
alter table public.task_repeats alter column project_id drop not null;

commit;
