-- ============================================================
-- Phase 0 / 06: Private work-file bucket and upload limits
-- STATUS: PROPOSED. Not applied. Part of docs/phase-0-storage-plan.md (S1).
-- Additive and reversible. Nothing is moved or deleted here.
--
-- 1. Creates the PRIVATE bucket "worksphere-private" for proofs, chat and
--    task attachments. No storage.objects policies exist, so only the
--    server (service_role) can read or write it; clients get signed URLs.
-- 2. Adds size and type limits to the two existing public buckets
--    (they currently have none). Limits only affect NEW uploads.
--
-- Values before this migration (for rollback):
--   worksphere-avatars  public=true  file_size_limit=none  allowed_mime_types=none
--   worksphere-files    public=true  file_size_limit=none  allowed_mime_types=none
-- Rollback:
--   update storage.buckets set file_size_limit = null, allowed_mime_types = null
--    where id in ('worksphere-avatars', 'worksphere-files');
--   (and, only if the new bucket is empty) delete from storage.buckets where id = 'worksphere-private';
-- ============================================================
begin;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'worksphere-private', 'worksphere-private', false, 10485760,
  array[
    'image/jpeg', 'image/png', 'image/webp', 'image/gif',
    'application/pdf', 'text/plain', 'text/csv',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'application/vnd.openxmlformats-officedocument.presentationml.presentation'
  ]
)
on conflict (id) do update
  set public = false,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

update storage.buckets
   set file_size_limit = 2097152,
       allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp', 'image/gif']
 where id = 'worksphere-avatars';

-- Holds logos (500 KB limit is enforced by the API) and the legacy proof images.
update storage.buckets
   set file_size_limit = 10485760,
       allowed_mime_types = array[
         'image/jpeg', 'image/png', 'image/webp', 'image/gif',
         'application/pdf', 'text/plain', 'text/csv',
         'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
         'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
         'application/vnd.openxmlformats-officedocument.presentationml.presentation'
       ]
 where id = 'worksphere-files';

commit;
