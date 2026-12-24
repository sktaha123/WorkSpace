-- ============================================================
-- Phase 8 / 23: mentions in channels
-- STATUS: APPLIED 2026-12-24
--
--   messages.mentions  who a channel message mentions: [{ "id": <profile id>, "name": <the name as written> }].
--                      The name is kept so that old messages still show it after someone changes theirs.
--                      Null when nobody is mentioned.
--
-- Existing messages: unchanged, nobody is mentioned in them.
-- Only the server writes and reads messages, so no new rights are needed.
--
-- Apply before deploying the server that uses it.
--
-- Rollback:
--   alter table public.messages drop column mentions;
-- ============================================================
begin;

alter table public.messages
  add column mentions jsonb,
  add constraint messages_mentions_check check (jsonb_typeof(mentions) = 'array');

commit;
