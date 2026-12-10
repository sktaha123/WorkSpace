-- ============================================================
-- Phase 0 undo: removes every object migrations 01-03 added and
-- prepares the database for the saved pre-Phase-0 export to be
-- replayed.
-- STATUS: PROPOSED. Not applied. Never run without approval.
--
-- This file does NOT commit. Run it as ONE script in the SQL editor,
-- in this order:
--
--   1. This file (it opens a transaction and ends with the drops).
--   2. In the SAME script, paste from your saved
--      schema_before_phase0.sql ONLY these statement groups:
--        - the "create or replace function" statements (section 50)
--        - the "create policy" statements (section 80)
--        - the revoke / grant statements (sections 90, 91, 92)
--   3. Run the verification queries at the bottom of the same script.
--   4. Type  commit;  only if they look right, otherwise  rollback;
--
-- If the script is executed without step 4 the transaction is
-- discarded, which is the safe outcome.
--
-- What this cannot undo (see docs/phase-0-execution-plan.md):
--   * Direct-message participants: dropping chats.initiator_user_id
--     discards who started each direct chat.
--   * Usernames lowercased by the new signup trigger for accounts
--     created while it was active.
--   * Migration 03 data changes (expired invitations, APPROVED to
--     VERIFIED): reverse them by hand from the ids recorded before 03.
--   * Migrations 04 and 05: irreversible by design.
--   * Default privileges changed by migration 01: compare the
--     "default privileges" comment lines in your export and re-apply
--     by hand, for example:
--       alter default privileges in schema public
--         grant all on tables to anon, authenticated, service_role;
--       alter default privileges in schema public
--         grant all on sequences to anon, authenticated, service_role;
--       alter default privileges in schema public
--         grant all on functions to anon, authenticated, service_role;
-- ============================================================
begin;

-- 1. Every policy in public is dropped; the originals come back from
--    the saved export (section 80).
do $undo$
declare r record;
begin
  for r in select policyname, tablename from pg_policies where schemaname = 'public' loop
    execute format('drop policy %I on public.%I', r.policyname, r.tablename);
  end loop;
end $undo$;

-- 2. Triggers added by Phase 0.
drop trigger if exists trg_guard_profile      on public.profiles;
drop trigger if exists trg_guard_company      on public.companies;
drop trigger if exists trg_server_only        on public.company_members;
drop trigger if exists trg_server_only        on public.invitations;
drop trigger if exists trg_server_only        on public.company_verifications;
drop trigger if exists trg_protect_owner      on public.company_members;

-- 3. Functions added by Phase 0. (Functions that Phase 0 only replaced
--    are restored by the export's "create or replace" statements, and
--    search_users_global is recreated the same way if migration 03 ran.)
drop function if exists public.search_users(text);
drop function if exists public.find_user_id_by_email(text);
drop function if exists public.accept_invitation(text, uuid);

-- 4. Helper schema and everything in it.
drop schema if exists private cascade;

-- 5. Direct-message participant column and its index.
drop index  if exists public.chats_direct_pair_idx;
alter table public.chats drop column if exists initiator_user_id;

-- 6. Constraint added by migration 01.
alter table public.profiles drop constraint if exists profiles_system_role_check;

-- 7. PASTE the saved export statements here (sections 50, 80, 90, 91, 92).

-- 8. Verification (run after pasting; compare with the export's row counts
--    and with the policy and grant lists you saved):
--   select count(*) from pg_policies where schemaname = 'public';
--   select grantee, table_name, privilege_type
--     from information_schema.role_table_grants
--    where table_schema = 'public' and grantee in ('anon', 'authenticated')
--    order by 2, 1, 3;
--   select proname from pg_proc where pronamespace = 'public'::regnamespace order by 1;

-- 9. Then:  commit;   (or  rollback;  to abandon the undo)
