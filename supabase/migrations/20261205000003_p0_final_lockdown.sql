-- ============================================================
-- Phase 0 / 03: Remove the last direct client access, protect
-- Owners, normalise data (reversible)
-- STATUS: PROPOSED. Not applied.
-- Apply ONLY AFTER the Phase 0 client and server are deployed.
-- Running it earlier breaks username login, and the owner trigger
-- would freeze any Owner role granted by the old, unchecked API.
-- ============================================================
begin;

-- ------------------------------------------------------------
-- 1. Profiles: no direct client access
-- ------------------------------------------------------------
revoke all on public.profiles from anon, authenticated;
revoke select (id, username)                    on public.profiles from anon;
revoke select (id, username, name, system_role) on public.profiles from authenticated;
revoke insert (id, username, name, system_role) on public.profiles from authenticated;
revoke update (id, username, name, system_role) on public.profiles from authenticated;

drop policy if exists "Allow public username lookup"                      on public.profiles;
drop policy if exists "Public profiles selectable by authenticated users" on public.profiles;
drop policy if exists "Users can update own profile"                      on public.profiles;
drop policy if exists "Users can insert own profile"                      on public.profiles;

create policy p0_profiles_select on public.profiles for select to authenticated
  using (id = (select auth.uid())
         or private.shares_company(id)
         or private.is_super_admin());

drop function if exists public.search_users_global(text, uuid);

-- ------------------------------------------------------------
-- 2. An OWNER membership can never be demoted or deactivated,
--    by any role, including the server. (DELETE is not guarded,
--    so deleting a company still cascades.)
--    Preflight P2 in docs/phase-0-plan.md must return no rows.
-- ------------------------------------------------------------
create or replace function private.protect_owner_membership()
returns trigger language plpgsql set search_path = '' as $$
begin
  if old.role = 'OWNER' and (
       new.role       is distinct from 'OWNER'
    or new.status     is distinct from 'ACTIVE'
    or new.user_id    is distinct from old.user_id
    or new.company_id is distinct from old.company_id
  ) then
    raise exception 'owner membership cannot be demoted or deactivated'
      using errcode = '42501';
  end if;
  return new;
end $$;

revoke execute on function private.protect_owner_membership() from public, anon, authenticated;

drop trigger if exists trg_protect_owner on public.company_members;
create trigger trg_protect_owner
  before update on public.company_members
  for each row execute function private.protect_owner_membership();

-- ------------------------------------------------------------
-- 3. Reversible data normalisation (formerly D3 and D4).
--    Record the affected ids first: see plan section 7.
-- ------------------------------------------------------------
update public.invitations set status = 'EXPIRED'
 where status = 'PENDING' and expires_at <= now();

update public.companies set verification_status = 'VERIFIED'
 where verification_status = 'APPROVED';

commit;
