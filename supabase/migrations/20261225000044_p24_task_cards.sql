-- ============================================================
-- Phase 24 / 44: a task shared in chat
-- STATUS: APPLIED to the live database on 2026-12-25
--
--   messages.shared_task_id   the task a message shows as a card (docs/chat-plan.md). The words of the message are the
--                             title it had then, and stay when the task is deleted.
--
-- Adds only: existing rows stay as they are, and the server from before keeps working.
--
-- Rollback:
--   alter table public.messages drop column shared_task_id;
-- ============================================================
begin;
set local lock_timeout = '5s';

alter table public.messages
  add column shared_task_id uuid constraint messages_shared_task_id_fkey references public.tasks (id) on delete set null;
create index idx_messages_shared_task_id on public.messages (shared_task_id) where shared_task_id is not null;

commit;
