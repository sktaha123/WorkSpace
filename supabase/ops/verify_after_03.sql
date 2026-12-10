-- ============================================================
-- WorkSphere Phase 0: checks to run AFTER migration 03 (READ-ONLY)
--
-- One SELECT. It changes nothing. Paste it into the Supabase SQL editor
-- ("Run without RLS" is fine, it creates nothing) and run it.
--
-- Read the "status" column:
--   OK     the check matches the expected result of 03
--   CHECK  send the whole result table to Claude
--   info   compare "value" with the same row in the before-03 result
-- ============================================================
select check_name, value, expected,
       case when expected = 'info' then 'info'
            when value = expected then 'OK' else 'CHECK' end as status
from (values
  -- profiles: no direct client access of any kind
  ('anon: any privilege on profiles columns',
     has_any_column_privilege('anon', 'public.profiles', 'select,insert,update,references')::text, 'false'),
  ('authenticated: any privilege on profiles columns',
     has_any_column_privilege('authenticated', 'public.profiles', 'select,insert,update,references')::text, 'false'),
  ('tables where anon/authenticated hold ANY privilege (table or column)',
     (select count(*)::text from pg_class c join pg_namespace n on n.oid = c.relnamespace
       where n.nspname = 'public' and c.relkind in ('r', 'p')
         and (has_any_column_privilege('anon', c.oid, 'select,insert,update,references')
           or has_any_column_privilege('authenticated', c.oid, 'select,insert,update,references')
           or has_table_privilege('anon', c.oid, 'select,insert,update,delete,truncate,references,trigger')
           or has_table_privilege('authenticated', c.oid, 'select,insert,update,delete,truncate,references,trigger'))), '0'),
  ('policies on profiles (only p0_profiles_select should remain)',
     (select string_agg(policyname, ',') from pg_policies where schemaname = 'public' and tablename = 'profiles'),
     'p0_profiles_select'),
  ('old search_users_global dropped',
     (select count(*)::text from pg_proc where pronamespace = 'public'::regnamespace and proname = 'search_users_global'), '0'),
  ('search_users still callable by authenticated',
     has_function_privilege('authenticated', 'public.search_users(text)', 'execute')::text, 'true'),
  ('public functions executable by anon/authenticated other than search_users',
     (select count(*)::text from pg_proc p
       where p.pronamespace = 'public'::regnamespace and p.prokind = 'f' and p.proname <> 'search_users'
         and (has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute'))), '0'),
  -- Owner protection
  ('trg_protect_owner exists on company_members',
     (select count(*)::text from pg_trigger where not tgisinternal and tgname = 'trg_protect_owner'
        and tgrelid = 'public.company_members'::regclass), '1'),
  ('protect_owner_membership not executable by clients',
     (not (has_function_privilege('anon', 'private.protect_owner_membership()', 'execute')
        or has_function_privilege('authenticated', 'private.protect_owner_membership()', 'execute')))::text, 'true'),
  -- data normalisation
  ('PENDING invitations already past expiry',
     (select count(*)::text from public.invitations where status = 'PENDING' and expires_at <= now()), '0'),
  ('companies still on verification_status APPROVED',
     (select count(*)::text from public.companies where verification_status = 'APPROVED'), '0'),
  -- everything from 01 and 02 still in place
  ('guard triggers',
     (select count(*)::text from pg_trigger where not tgisinternal
        and tgname in ('trg_guard_profile', 'trg_guard_company')), '2'),
  ('server-only triggers',
     (select count(*)::text from pg_trigger where not tgisinternal and tgname = 'trg_server_only'), '3'),
  ('p0_ read policies (18 from 02 plus p0_profiles_select)',
     (select count(*)::text from pg_policies where schemaname = 'public' and policyname like 'p0\_%'), '19'),
  ('tables with RLS disabled',
     (select count(*)::text from pg_class c join pg_namespace n on n.oid = c.relnamespace
       where n.nspname = 'public' and c.relkind in ('r', 'p') and not c.relrowsecurity), '0'),
  ('Super Admin accounts',
     (select count(*)::text from public.profiles where system_role = 'SUPER_ADMIN'), '1'),
  -- nothing was lost: compare with the before-03 result
  ('rows profiles',        (select count(*)::text from public.profiles), 'info'),
  ('rows company_members', (select count(*)::text from public.company_members), 'info'),
  ('rows invitations',     (select count(*)::text from public.invitations), 'info'),
  ('rows companies',       (select count(*)::text from public.companies), 'info')
) as v(check_name, value, expected);
