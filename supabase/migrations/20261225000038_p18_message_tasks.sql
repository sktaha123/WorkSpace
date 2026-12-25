-- ============================================================
-- Phase 18 / 38: a task made from a chat message
-- STATUS: APPLIED to the live database on 2026-12-25
--
--   messages.task_id   the task that was made from it (docs/chat-plan.md). Empty again when that task is deleted.
--
-- Adds only: existing rows stay as they are, and the server from before keeps working.
--
-- Rollback:
--   alter table public.messages drop column task_id;
-- ============================================================
begin;
set local lock_timeout = '5s';

alter table public.messages
  add column task_id uuid constraint messages_task_id_fkey references public.tasks (id) on delete set null;
create index idx_messages_task_id on public.messages (task_id) where task_id is not null;

commit;
