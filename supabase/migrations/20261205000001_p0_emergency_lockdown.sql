-- ============================================================
-- Phase 0 / 01: Emergency lockdown
-- STATUS: PROPOSED. Not applied. Review before running.
--
-- Compatible with the CURRENT client and server code:
--   * the browser only uses auth.* and public.profiles
--     (username lookup on login, profile upsert on signup)
--   * the Express server uses service_role
--
-- Closes: Super Admin self-promotion, forged invitations,
-- client writes to every other table, anonymous phone harvesting.
-- ============================================================
begin;

create schema if not exists private;
revoke all on schema private from public;

-- ------------------------------------------------------------
-- 1. Remove client table privileges
-- ------------------------------------------------------------
revoke all on all tables    in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;

-- Temporary, column-level access still needed by the current client.
-- Removed in migration 03.
grant select (id, username)                    on public.profiles to anon;
grant select (id, username, name, system_role) on public.profiles to authenticated;
grant insert (id, username, name, system_role) on public.profiles to authenticated;
grant update (id, username, name, system_role) on public.profiles to authenticated;

-- New objects must not be exposed to clients automatically.
alter default privileges in schema public revoke all     on tables    from anon, authenticated;
alter default privileges in schema public revoke all     on sequences from anon, authenticated;
alter default privileges in schema public revoke execute on functions from anon, authenticated;
alter default privileges                  revoke execute on functions from public;

-- No client may call public functions. The server keeps access.
revoke execute on all functions in schema public from public, anon, authenticated;
grant  execute on all functions in schema public to service_role;

-- ------------------------------------------------------------
-- 2. Drop permissive and write policies (profiles handled in 03)
-- ------------------------------------------------------------
drop policy if exists "Company members can view company details"  on public.companies;
drop policy if exists "Company owners can update company details" on public.companies;
drop policy if exists "Users can create companies"                on public.companies;
drop policy if exists "owners delete company"                     on public.companies;

drop policy if exists "Company members can view tasks"            on public.tasks;
drop policy if exists "Company members can create tasks"          on public.tasks;
drop policy if exists "Task assignees or owners can update tasks" on public.tasks;

drop policy if exists "Users can view own or company attendance"  on public.attendance;
drop policy if exists "Users can insert own attendance"           on public.attendance;
drop policy if exists "Users can update own attendance"           on public.attendance;

drop policy if exists "Company members can view invitations"      on public.invitations;
drop policy if exists "Company members can create invitations"    on public.invitations;

drop policy if exists "Users can view own notifications"          on public.notifications;
drop policy if exists "system inserts notifications"              on public.notifications;
drop policy if exists "users update own notifications"            on public.notifications;

drop policy if exists "Company members can view activity logs"    on public.activity_logs;

drop policy if exists "follows viewable"                          on public.profile_connections;
drop policy if exists "users can follow"                          on public.profile_connections;
drop policy if exists "users respond to requests"                 on public.profile_connections;
drop policy if exists "users can unfollow"                        on public.profile_connections;

drop policy if exists "Authenticated users can manage project members" on public.project_members;
drop policy if exists "Authenticated users can view project members"   on public.project_members;

drop policy if exists "members view projects"    on public.projects;
drop policy if exists "members create projects"  on public.projects;
drop policy if exists "members update projects"  on public.projects;
drop policy if exists "managers delete projects" on public.projects;

drop policy if exists "admins view verification"   on public.company_verifications;
drop policy if exists "admins submit verification" on public.company_verifications;
drop policy if exists "superadmin reviews"         on public.company_verifications;

drop policy if exists "members view subtasks"   on public.subtasks;
drop policy if exists "members create subtasks" on public.subtasks;
drop policy if exists "members update subtasks" on public.subtasks;
drop policy if exists "members delete subtasks" on public.subtasks;

drop policy if exists "Members view proof of work"             on public.proof_of_work;
drop policy if exists "Assigned user can insert proof of work" on public.proof_of_work;

drop policy if exists "Members view task rejections"           on public.task_rejections;
drop policy if exists "Admins and Managers can log rejections" on public.task_rejections;

-- ------------------------------------------------------------
-- 3. Protected-column guards (defence in depth: they still hold
--    if a future migration re-grants table privileges).
--    SECURITY INVOKER on purpose: current_user is the caller's
--    role, so service_role and SECURITY DEFINER functions pass.
-- ------------------------------------------------------------
create or replace function private.guard_profile_columns()
returns trigger language plpgsql set search_path = '' as $$
begin
  if current_user in ('anon', 'authenticated') then
    if tg_op = 'INSERT' then
      if coalesce(new.system_role, 'USER') <> 'USER'
         or coalesce(new.followers_count, 0) <> 0
         or coalesce(new.following_count, 0) <> 0 then
        raise exception 'protected profile column' using errcode = '42501';
      end if;
    elsif new.id              is distinct from old.id
       or new.system_role     is distinct from old.system_role
       or new.followers_count is distinct from old.followers_count
       or new.following_count is distinct from old.following_count
       or new.created_at      is distinct from old.created_at then
      raise exception 'protected profile column' using errcode = '42501';
    end if;
  end if;
  return new;
end $$;

drop trigger if exists trg_guard_profile on public.profiles;
create trigger trg_guard_profile
  before insert or update on public.profiles
  for each row execute function private.guard_profile_columns();

create or replace function private.guard_company_columns()
returns trigger language plpgsql set search_path = '' as $$
begin
  if current_user in ('anon', 'authenticated') then
    if tg_op = 'INSERT' then
      if coalesce(new.is_verified, false)
         or coalesce(new.verification_status, 'UNVERIFIED') <> 'UNVERIFIED'
         or coalesce(new.status, 'ACTIVE') <> 'ACTIVE' then
        raise exception 'protected company column' using errcode = '42501';
      end if;
    elsif new.id                  is distinct from old.id
       or new.owner_id            is distinct from old.owner_id
       or new.is_verified         is distinct from old.is_verified
       or new.verification_status is distinct from old.verification_status
       or new.status              is distinct from old.status
       or new.unique_id           is distinct from old.unique_id
       or new.invite_code         is distinct from old.invite_code then
      raise exception 'protected company column' using errcode = '42501';
    end if;
  end if;
  return new;
end $$;

drop trigger if exists trg_guard_company on public.companies;
create trigger trg_guard_company
  before insert or update on public.companies
  for each row execute function private.guard_company_columns();

-- Tables that are server-only for writes.
create or replace function private.reject_client_writes()
returns trigger language plpgsql set search_path = '' as $$
begin
  if current_user in ('anon', 'authenticated') then
    raise exception '% is server-managed', tg_table_name using errcode = '42501';
  end if;
  return coalesce(new, old);
end $$;

drop trigger if exists trg_server_only on public.company_members;
create trigger trg_server_only
  before insert or update or delete on public.company_members
  for each row execute function private.reject_client_writes();

drop trigger if exists trg_server_only on public.invitations;
create trigger trg_server_only
  before insert or update or delete on public.invitations
  for each row execute function private.reject_client_writes();

drop trigger if exists trg_server_only on public.company_verifications;
create trigger trg_server_only
  before insert or update or delete on public.company_verifications
  for each row execute function private.reject_client_writes();

-- NOTE: the "Owner cannot be demoted" trigger is deliberately NOT here.
-- The current API still lets non-Owners grant OWNER; adding the trigger
-- before the role checks ship would make such an escalation permanent.
-- It is added in migration 03, after the Phase 0 code is deployed.

alter table public.profiles drop constraint if exists profiles_system_role_check;
alter table public.profiles
  add constraint profiles_system_role_check check (system_role in ('USER', 'SUPER_ADMIN'));

commit;
