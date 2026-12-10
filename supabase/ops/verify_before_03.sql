-- ============================================================
-- WorkSphere Phase 0: checks to run BEFORE migration 03 (READ-ONLY)
--
-- One SELECT. It changes nothing. Paste it into the Supabase SQL editor
-- ("Run without RLS" is fine, it creates nothing) and run it.
--
-- Read the "status" column:
--   OK     the check matches what 03 needs
--   CHECK  stop and send the whole result table to Claude
--   info   not a pass/fail; keep the "value" for the record
--
-- Do NOT run migration 03 unless every pass/fail row says OK.
-- ============================================================
select check_name, value, expected,
       case when expected = 'info' then 'info'
            when value = expected then 'OK' else 'CHECK' end as status
from (values
  -- P2: the Owner trigger in 03 freezes OWNER rows, so they must be correct first
  ('P2  OWNER memberships that do not match companies.owner_id',
     (select count(*)::text from public.company_members m
        join public.companies c on c.id = m.company_id
       where m.role = 'OWNER' and m.user_id <> c.owner_id), '0'),
  ('P2b OWNER memberships that are not ACTIVE (would be frozen)',
     (select count(*)::text from public.company_members where role = 'OWNER' and status <> 'ACTIVE'), '0'),
  ('P2c companies with no ACTIVE OWNER membership',
     (select count(*)::text from public.companies c
       where not exists (select 1 from public.company_members m
                          where m.company_id = c.id and m.role = 'OWNER' and m.status = 'ACTIVE')), 'info'),
  -- P3 and Super Admin
  ('P3  usernames that collide ignoring case',
     (select count(*)::text from (select lower(username) from public.profiles
                                   group by 1 having count(*) > 1) x), '0'),
  ('Super Admin accounts',
     (select count(*)::text from public.profiles where system_role = 'SUPER_ADMIN'), '1'),
  -- 01 and 02 must be in place
  ('migration 01: guard triggers',
     (select count(*)::text from pg_trigger where not tgisinternal
        and tgname in ('trg_guard_profile', 'trg_guard_company')), '2'),
  ('migration 01: server-only triggers',
     (select count(*)::text from pg_trigger where not tgisinternal and tgname = 'trg_server_only'), '3'),
  ('migration 02: private helper functions',
     (select count(*)::text from pg_proc where pronamespace = 'private'::regnamespace
        and proname in ('is_super_admin','company_role','is_company_member','has_company_role',
                        'shares_company','project_company','can_access_task','role_can_assign','can_access_chat')), '9'),
  ('migration 02: p0_ read policies',
     (select count(*)::text from pg_policies where schemaname = 'public' and policyname like 'p0\_%'), '18'),
  ('migration 02: search_users exists',
     (select count(*)::text from pg_proc where pronamespace = 'public'::regnamespace and proname = 'search_users'), '1'),
  -- state 03 is about to change
  ('profiles policies today (03 drops these 4)',
     (select count(*)::text from pg_policies where schemaname = 'public' and tablename = 'profiles'), '4'),
  ('trg_protect_owner does not exist yet',
     (select count(*)::text from pg_trigger where not tgisinternal and tgname = 'trg_protect_owner'), '0'),
  -- rows 03 will change: KEEP THESE IDS so the change can be reversed by hand
  ('PENDING invitations that 03 will mark EXPIRED (count)',
     (select count(*)::text from public.invitations where status = 'PENDING' and expires_at <= now()), 'info'),
  ('  their ids',
     coalesce((select string_agg(id::text, ',') from public.invitations
                where status = 'PENDING' and expires_at <= now()), '(none)'), 'info'),
  ('companies with verification_status APPROVED that 03 will set to VERIFIED (count)',
     (select count(*)::text from public.companies where verification_status = 'APPROVED'), 'info'),
  ('  their ids',
     coalesce((select string_agg(id::text, ',') from public.companies
                where verification_status = 'APPROVED'), '(none)'), 'info'),
  -- baseline row counts, to compare after 03
  ('rows profiles',      (select count(*)::text from public.profiles), 'info'),
  ('rows company_members', (select count(*)::text from public.company_members), 'info'),
  ('rows invitations',   (select count(*)::text from public.invitations), 'info'),
  ('rows companies',     (select count(*)::text from public.companies), 'info')
) as v(check_name, value, expected);
