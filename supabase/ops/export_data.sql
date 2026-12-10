-- ============================================================
-- WorkSphere: data backup of the public schema (READ-ONLY)
--
-- One SELECT. It changes nothing. It returns ONE cell (column
-- "data_export") of JSON containing every row of the 19 public
-- tables.
--
-- It deliberately leaves out company_verifications.aadhaar_number
-- and national_id_link: identity values are being retired, so no
-- new copy of them is made. A restore therefore cannot bring them
-- back, which is the intended outcome.
--
-- It also leaves out secret-like values: invitations.token and
-- companies.invite_code (join credentials). After a restore, expired
-- invitations must be re-sent and the invite code regenerated.
--
-- It also leaves out auth.users (no Phase 0 migration touches the
-- auth schema) and storage objects (Phase 0 does not touch them
-- until the private-bucket step).
--
-- The result contains personal data (names, emails of members via
-- profiles, phone numbers, chat messages). Save it OUTSIDE the
-- OneDrive folder, e.g. C:\WorkSphereBackups\2026-12-10\data.json,
-- and delete it about two weeks after Phase 0 is verified.
--
-- Restore one table (only if rows are lost or damaged), with the
-- file's full text between the quotes. Insert in this order so
-- foreign keys are satisfied: profiles, companies, departments,
-- company_members, projects, project_members, tasks, subtasks,
-- proof_of_work, task_rejections, attendance, leaves, chats,
-- messages, invitations, notifications, activity_logs,
-- company_verifications, profile_connections.
--
--   insert into public.tasks
--   select * from jsonb_populate_recordset(null::public.tasks,
--     '<paste the whole JSON here>'::jsonb -> 'tasks')
--   on conflict (id) do nothing;
--
-- Triggers fire during a restore (progress, follower counts); review
-- those counters afterwards.
-- ============================================================
select jsonb_pretty(jsonb_build_object(
  'exported_at', now(),
  'activity_logs',         (select coalesce(jsonb_agg(to_jsonb(t)), '[]'::jsonb) from public.activity_logs t),
  'attendance',            (select coalesce(jsonb_agg(to_jsonb(t)), '[]'::jsonb) from public.attendance t),
  'chats',                 (select coalesce(jsonb_agg(to_jsonb(t)), '[]'::jsonb) from public.chats t),
  'companies',             (select coalesce(jsonb_agg(to_jsonb(t) - 'invite_code'), '[]'::jsonb) from public.companies t),
  'company_members',       (select coalesce(jsonb_agg(to_jsonb(t)), '[]'::jsonb) from public.company_members t),
  'company_verifications', (select coalesce(jsonb_agg(to_jsonb(t) - 'aadhaar_number' - 'national_id_link'), '[]'::jsonb) from public.company_verifications t),
  'departments',           (select coalesce(jsonb_agg(to_jsonb(t)), '[]'::jsonb) from public.departments t),
  'invitations',           (select coalesce(jsonb_agg(to_jsonb(t) - 'token'), '[]'::jsonb) from public.invitations t),
  'leaves',                (select coalesce(jsonb_agg(to_jsonb(t)), '[]'::jsonb) from public.leaves t),
  'messages',              (select coalesce(jsonb_agg(to_jsonb(t)), '[]'::jsonb) from public.messages t),
  'notifications',         (select coalesce(jsonb_agg(to_jsonb(t)), '[]'::jsonb) from public.notifications t),
  'profile_connections',   (select coalesce(jsonb_agg(to_jsonb(t)), '[]'::jsonb) from public.profile_connections t),
  'profiles',              (select coalesce(jsonb_agg(to_jsonb(t)), '[]'::jsonb) from public.profiles t),
  'project_members',       (select coalesce(jsonb_agg(to_jsonb(t)), '[]'::jsonb) from public.project_members t),
  'projects',              (select coalesce(jsonb_agg(to_jsonb(t)), '[]'::jsonb) from public.projects t),
  'proof_of_work',         (select coalesce(jsonb_agg(to_jsonb(t)), '[]'::jsonb) from public.proof_of_work t),
  'subtasks',              (select coalesce(jsonb_agg(to_jsonb(t)), '[]'::jsonb) from public.subtasks t),
  'task_rejections',       (select coalesce(jsonb_agg(to_jsonb(t)), '[]'::jsonb) from public.task_rejections t),
  'tasks',                 (select coalesce(jsonb_agg(to_jsonb(t)), '[]'::jsonb) from public.tasks t)
)) as data_export;
