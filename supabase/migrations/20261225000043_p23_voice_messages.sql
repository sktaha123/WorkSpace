-- ============================================================
-- Phase 23 / 43: voice messages
-- STATUS: APPLIED to the live database on 2026-12-25
--
-- The private bucket also takes sound, for voice messages in chat (docs/chat-plan.md). Nothing else changes.
--
-- Rollback (sound that is already there stays):
--   update storage.buckets set allowed_mime_types = array(
--     select t from unnest(allowed_mime_types) t where t not in ('audio/webm', 'audio/mp4', 'audio/ogg')
--   ) where id = 'worksphere-private';
-- ============================================================
begin;

update storage.buckets
   set allowed_mime_types = allowed_mime_types || array['audio/webm', 'audio/mp4', 'audio/ogg']
 where id = 'worksphere-private' and not ('audio/webm' = any (allowed_mime_types));

commit;
