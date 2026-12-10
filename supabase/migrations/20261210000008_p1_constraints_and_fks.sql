-- ============================================================
-- Phase 1 / 08: value constraints, duplicate FK, delete rules, cross-company FKs
-- STATUS: PROPOSED. Not applied. Part of docs/phase-1-plan.md (P1-2).
--
-- 1. CHECK constraints (D2). The value list was approved on 2026-12-10. Every
--    row in the live database already satisfies them (verified before writing).
--    Deliberately NOT constrained: notifications.type / entity_type,
--    activity_logs.action (open sets), task_files.file_type, companies.state
--    (address), attendance.status (only PRESENT exists), projects.status is
--    limited to the two values the product uses.
-- 2. Remove the duplicate foreign key project_members.user_id -> profiles.
-- 3. Delete rules (D3): deleting a user keeps the work and clears who made it.
--    Needs tasks.created_by and projects.created_by to allow NULL.
-- 4. Cross-company integrity (D4): a task must belong to a project of its own
--    company, a subtask to a task of its own company. These REPLACE the old
--    single-column foreign keys (keeping both would give PostgREST two
--    relationships between the tables and break the embeds).
--
-- The server validates the same value lists first (server/utils/enums.js), so a
-- bad value is a 400, not a database error. That code must be deployed BEFORE
-- this migration is applied.
--
-- Rollback (nothing is lost; no data is changed by this migration):
--   1. alter table ... drop constraint <name>   for each *_check added below
--   2. alter table public.project_members add constraint fk_project_members_profiles
--        foreign key (user_id) references public.profiles(id) on delete cascade;
--   3. restore the three foreign keys without "on delete set null":
--        tasks_created_by_fkey, projects_created_by_fkey, leaves_reviewed_by_fkey
--      and, only if no row has a NULL author yet,
--        alter table public.tasks alter column created_by set not null;
--        alter table public.projects alter column created_by set not null;
--   4. alter table public.tasks drop constraint tasks_project_company_fkey;
--      alter table public.subtasks drop constraint subtasks_task_company_fkey;
--      alter table public.tasks add constraint tasks_project_id_fkey
--        foreign key (project_id) references public.projects(id) on delete cascade;
--      alter table public.subtasks add constraint subtasks_task_id_fkey
--        foreign key (task_id) references public.tasks(id) on delete cascade;
--      alter table public.tasks drop constraint tasks_id_company_key;
--      alter table public.projects drop constraint projects_id_company_key;
-- ============================================================
begin;

-- ---------- 1. CHECK constraints ----------
alter table public.tasks
  add constraint tasks_status_check check (status in ('TODO', 'IN_PROGRESS', 'REVIEW', 'COMPLETED')),
  add constraint tasks_priority_check check (priority in ('critical', 'high', 'medium', 'low'));

alter table public.subtasks
  add constraint subtasks_status_check check (status in ('TODO', 'IN_PROGRESS', 'COMPLETED'));

alter table public.projects
  add constraint projects_priority_check check (priority in ('CRITICAL', 'HIGH', 'MEDIUM', 'LOW')),
  add constraint projects_status_check check (status in ('IN_PROGRESS', 'COMPLETED'));

alter table public.company_members
  add constraint company_members_role_check check (role in ('OWNER', 'ADMIN', 'MANAGER', 'EMPLOYEE')),
  add constraint company_members_status_check check (status in ('ACTIVE', 'INACTIVE'));

alter table public.invitations
  add constraint invitations_role_check check (role in ('OWNER', 'ADMIN', 'MANAGER', 'EMPLOYEE')),
  add constraint invitations_status_check check (status in ('PENDING', 'ACCEPTED', 'EXPIRED', 'DECLINED'));

alter table public.leaves
  add constraint leaves_status_check check (status in ('PENDING', 'APPROVED', 'REJECTED')),
  add constraint leaves_leave_type_check check (leave_type in ('CASUAL', 'SICK', 'ANNUAL', 'MATERNITY'));

alter table public.company_verifications
  add constraint company_verifications_status_check check (status in ('PENDING', 'APPROVED', 'REJECTED'));

alter table public.companies
  add constraint companies_status_check check (status in ('ACTIVE', 'SUSPENDED')),
  add constraint companies_company_type_check check (company_type in ('OFFICE', 'REMOTE', 'HYBRID'));

alter table public.chats
  add constraint chats_type_check check (type in ('COMPANY', 'DIRECT')),
  add constraint chats_category_check check (category in ('GENERAL', 'DIRECT'));

alter table public.project_members
  add constraint project_members_role_check check (role in ('LEAD', 'MEMBER'));

alter table public.profile_connections
  add constraint profile_connections_status_check check (status in ('PENDING', 'FOLLOWING', 'ACCEPTED'));

-- ---------- 2. duplicate foreign key ----------
-- project_members_user_id_fkey stays; it is the identical constraint.
alter table public.project_members drop constraint fk_project_members_profiles;

-- ---------- 3. delete rules ----------
alter table public.tasks alter column created_by drop not null;
alter table public.projects alter column created_by drop not null;

alter table public.tasks
  drop constraint tasks_created_by_fkey,
  add constraint tasks_created_by_fkey
    foreign key (created_by) references auth.users(id) on delete set null;

alter table public.projects
  drop constraint projects_created_by_fkey,
  add constraint projects_created_by_fkey
    foreign key (created_by) references auth.users(id) on delete set null;

alter table public.leaves
  drop constraint leaves_reviewed_by_fkey,
  add constraint leaves_reviewed_by_fkey
    foreign key (reviewed_by) references auth.users(id) on delete set null;

-- ---------- 4. cross-company integrity ----------
alter table public.projects add constraint projects_id_company_key unique (id, company_id);
alter table public.tasks    add constraint tasks_id_company_key    unique (id, company_id);

alter table public.tasks
  drop constraint tasks_project_id_fkey,
  add constraint tasks_project_company_fkey
    foreign key (project_id, company_id) references public.projects (id, company_id) on delete cascade;

alter table public.subtasks
  drop constraint subtasks_task_id_fkey,
  add constraint subtasks_task_company_fkey
    foreign key (task_id, company_id) references public.tasks (id, company_id) on delete cascade;

commit;
