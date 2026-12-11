-- ============================================================
-- Phase 1 / 10: automatic updated_at on every table that has the column
-- STATUS: APPLIED to the live project 2026-12-11 (recorded in Supabase history as p1_updated_at_triggers).
--
-- Today updated_at is only correct when the server code remembers to set it. Many
-- update paths do not (for example the follow-count trigger on profiles, direct
-- SQL fixes), so the column silently goes stale. The dashboard falls back to
-- tasks.updated_at when reviewed_at/submitted_at are empty, so a stale value
-- gives wrong performance numbers.
--
-- One shared function private.set_updated_at() (SECURITY INVOKER, search_path
-- empty) and one BEFORE UPDATE trigger on the 7 tables that have updated_at:
--   companies, company_verifications, profile_connections, profiles,
--   projects, subtasks, tasks
-- The trigger always stamps now(), so a value sent by a client or by the server
-- code is overwritten with the real update time. Server code that sets
-- updated_at itself keeps working and becomes redundant.
--
-- Behaviour to know about: any UPDATE statement bumps the column, including one
-- that changes nothing, and including trigger-driven updates (follow counts on
-- profiles, project progress on projects).
--
-- No row is touched by this migration. No data changes until a later UPDATE.
--
-- Rollback:
--   drop trigger trg_set_updated_at on public.<table>;   (for each of the 7)
--   drop function private.set_updated_at();
-- ============================================================
begin;

create or replace function private.set_updated_at()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

revoke all on function private.set_updated_at() from public, anon, authenticated;

create trigger trg_set_updated_at before update on public.companies
  for each row execute function private.set_updated_at();
create trigger trg_set_updated_at before update on public.company_verifications
  for each row execute function private.set_updated_at();
create trigger trg_set_updated_at before update on public.profile_connections
  for each row execute function private.set_updated_at();
create trigger trg_set_updated_at before update on public.profiles
  for each row execute function private.set_updated_at();
create trigger trg_set_updated_at before update on public.projects
  for each row execute function private.set_updated_at();
create trigger trg_set_updated_at before update on public.subtasks
  for each row execute function private.set_updated_at();
create trigger trg_set_updated_at before update on public.tasks
  for each row execute function private.set_updated_at();

commit;
