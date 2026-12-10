-- ============================================================
-- Phase 1 / 07: task_comments and task_files
-- STATUS: APPLIED to the live project on 2026-12-10 (rehearsal passed first, 7/7 checks;
-- supabase/ops/verify_after_07.sql all OK). Part of docs/phase-1-plan.md (P1-1).
--
-- The server already reads and writes both tables, but neither exists in the
-- live database: adding a task comment fails, the timeline's comment list is
-- silently empty, the "Revision requested" comment is lost, and task files
-- cannot be stored. This migration only ADDS two empty tables. It changes no
-- existing table, function, policy or row.
--
-- Same model as the other task tables (proof_of_work, task_rejections):
--   * RLS enabled; clients hold NO table privileges (the server uses service_role)
--   * an inert SELECT policy through private.can_access_task, ready for later
--   * trg_server_only blocks writes from anon/authenticated as a second guard
--   * user columns reference profiles(id) because the API embeds profiles(...)
--     on task_comments; authorship is kept (SET NULL) if a user is deleted
--
-- Deviations from the unused 20260728 init file, on purpose:
--   task_files.file_url is called file_path (it stores a private-bucket path,
--   not a URL); content and size limits are enforced by CHECK constraints.
--
-- Rollback (both tables are empty when this is applied):
--   drop table public.task_files;
--   drop table public.task_comments;
-- ============================================================
begin;

create table public.task_comments (
  id         uuid primary key default gen_random_uuid(),
  task_id    uuid not null references public.tasks(id) on delete cascade,
  user_id    uuid references public.profiles(id) on delete set null,
  content    text not null,
  created_at timestamptz not null default now(),
  constraint task_comments_content_len check (char_length(btrim(content)) between 1 and 5000)
);

create table public.task_files (
  id          uuid primary key default gen_random_uuid(),
  task_id     uuid not null references public.tasks(id) on delete cascade,
  file_name   text not null,
  file_path   text not null,
  file_type   text,
  file_size   integer,
  uploaded_by uuid references public.profiles(id) on delete set null,
  uploaded_at timestamptz not null default now(),
  constraint task_files_name_len check (char_length(file_name) between 1 and 255),
  constraint task_files_path_len check (char_length(file_path) between 1 and 1024),
  constraint task_files_size check (file_size is null or (file_size >= 0 and file_size <= 10485760))
);

create index task_comments_task_created_idx on public.task_comments (task_id, created_at desc);
create index task_comments_user_idx         on public.task_comments (user_id) where user_id is not null;
create index task_files_task_idx            on public.task_files (task_id);
create index task_files_uploader_idx        on public.task_files (uploaded_by) where uploaded_by is not null;

alter table public.task_comments enable row level security;
alter table public.task_files    enable row level security;

revoke all on public.task_comments from anon, authenticated;
revoke all on public.task_files    from anon, authenticated;
grant  all on public.task_comments to service_role;
grant  all on public.task_files    to service_role;

create policy p1_task_comments_select on public.task_comments
  for select to authenticated using (private.can_access_task(task_id));
create policy p1_task_files_select on public.task_files
  for select to authenticated using (private.can_access_task(task_id));

create trigger trg_server_only before insert or update or delete on public.task_comments
  for each row execute function private.reject_client_writes();
create trigger trg_server_only before insert or update or delete on public.task_files
  for each row execute function private.reject_client_writes();

commit;
