-- ============================================================
-- Phase 20 / 40: mute a chat
-- STATUS: APPLIED to the live database on 2026-12-25
--
--   chat_reads.muted_until   until when this person gets no alerts for this chat, null when it is not muted
--                            (docs/chat-plan.md)
--
-- Adds only: existing rows stay as they are, and the server from before keeps working.
--
-- Rollback:
--   alter table public.chat_reads drop column muted_until;
-- ============================================================
begin;
set local lock_timeout = '5s';

alter table public.chat_reads add column muted_until timestamptz;

commit;
