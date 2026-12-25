-- ============================================================
-- Phase 19 / 39: messages pinned to the top of a chat
-- STATUS: APPLIED to the live database on 2026-12-25
--
--   messages.pinned_at   when it was pinned, null when it is not (docs/chat-plan.md)
--   messages.pinned_by   who pinned it
--
-- Adds only: existing rows stay as they are, and the server from before keeps working.
--
-- Rollback:
--   alter table public.messages drop column pinned_by, drop column pinned_at;
-- ============================================================
begin;
set local lock_timeout = '5s';

alter table public.messages
  add column pinned_at timestamptz,
  add column pinned_by uuid constraint messages_pinned_by_fkey references public.profiles (id) on delete set null;
create index idx_messages_pinned on public.messages (chat_id, pinned_at desc) where pinned_at is not null;
create index idx_messages_pinned_by on public.messages (pinned_by) where pinned_by is not null;

commit;
