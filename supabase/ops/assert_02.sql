-- Assertions for migration 02 (plpgsql statements; wrapped by build_rehearsals.js).

-- B1 helper functions exist
select count(*) into v_n from pg_proc p
where p.pronamespace = 'private'::regnamespace
  and p.proname in ('is_super_admin', 'company_role', 'is_company_member', 'has_company_role',
                    'shares_company', 'project_company', 'can_access_task',
                    'role_can_assign', 'can_access_chat');
if v_n <> 9 then raise exception 'FAIL B1: expected 9 private helpers, found %', v_n; end if;
v_ok := v_ok + 1;

-- B2 every function in public and private pins search_path
-- (search_users_global is replaced and dropped in 03, so it is excluded)
select count(*) into v_n from pg_proc p
where p.pronamespace in ('public'::regnamespace, 'private'::regnamespace)
  and p.prokind = 'f' and p.proname <> 'search_users_global'
  and not exists (select 1 from unnest(coalesce(p.proconfig, '{}')) c where c like 'search_path=%');
if v_n <> 0 then raise exception 'FAIL B2: % functions have no pinned search_path', v_n; end if;
v_ok := v_ok + 1;

-- B3 the 18 new read policies exist and there are no write policies among them
select count(*) into v_n from pg_policies where schemaname = 'public' and policyname like 'p0\_%';
if v_n <> 18 then raise exception 'FAIL B3a: expected 18 p0_ policies, found %', v_n; end if;
select count(*) into v_n from pg_policies
where schemaname = 'public' and policyname like 'p0\_%' and cmd <> 'SELECT';
if v_n <> 0 then raise exception 'FAIL B3b: % p0_ policies are not SELECT-only', v_n; end if;
v_ok := v_ok + 1;

-- B4 chats additions
if not exists (select 1 from information_schema.columns
               where table_schema = 'public' and table_name = 'chats' and column_name = 'initiator_user_id') then
  raise exception 'FAIL B4a: chats.initiator_user_id missing';
end if;
if not exists (select 1 from pg_indexes where schemaname = 'public' and indexname = 'chats_direct_pair_idx') then
  raise exception 'FAIL B4b: chats_direct_pair_idx missing';
end if;
v_ok := v_ok + 1;

-- B5 function privileges
if not has_function_privilege('authenticated', 'public.search_users(text)', 'execute')
   or has_function_privilege('anon', 'public.search_users(text)', 'execute') then
  raise exception 'FAIL B5a: search_users privileges wrong';
end if;
if has_function_privilege('authenticated', 'public.find_user_id_by_email(text)', 'execute')
   or has_function_privilege('authenticated', 'public.accept_invitation(text, uuid)', 'execute')
   or has_function_privilege('anon', 'public.find_user_id_by_email(text)', 'execute')
   or has_function_privilege('anon', 'public.accept_invitation(text, uuid)', 'execute') then
  raise exception 'FAIL B5b: server-only functions are executable by clients';
end if;
if not has_function_privilege('service_role', 'public.find_user_id_by_email(text)', 'execute')
   or not has_function_privilege('service_role', 'public.accept_invitation(text, uuid)', 'execute') then
  raise exception 'FAIL B5c: service_role cannot run the server-only functions';
end if;
if has_function_privilege('authenticated', 'public.handle_new_user()', 'execute')
   or has_function_privilege('authenticated', 'public.update_project_progress()', 'execute')
   or has_function_privilege('authenticated', 'public.update_follow_counts()', 'execute')
   or has_function_privilege('authenticated', 'public.sync_company_verification_status()', 'execute') then
  raise exception 'FAIL B5d: trigger functions are executable by clients';
end if;
v_ok := v_ok + 1;

-- B6 private schema access
if has_schema_privilege('anon', 'private', 'usage') or not has_schema_privilege('authenticated', 'private', 'usage') then
  raise exception 'FAIL B6a: private schema usage grants are wrong';
end if;
if has_function_privilege('authenticated', 'private.role_can_assign(text, text)', 'execute')
   or has_function_privilege('authenticated', 'private.guard_profile_columns()', 'execute') then
  raise exception 'FAIL B6b: internal private functions are executable by clients';
end if;
if not has_function_privilege('authenticated', 'private.company_role(uuid)', 'execute') then
  raise exception 'FAIL B6c: policy helpers are not executable by authenticated';
end if;
v_ok := v_ok + 1;

-- B7 role-assignment rules (mirror of server/utils/roles.js)
if not private.role_can_assign('OWNER', 'OWNER')
   or not private.role_can_assign('OWNER', 'EMPLOYEE')
   or not private.role_can_assign('ADMIN', 'MANAGER')
   or not private.role_can_assign('ADMIN', 'EMPLOYEE')
   or private.role_can_assign('ADMIN', 'OWNER')
   or private.role_can_assign('ADMIN', 'ADMIN')
   or private.role_can_assign('MANAGER', 'EMPLOYEE')
   or private.role_can_assign('EMPLOYEE', 'EMPLOYEE')
   or private.role_can_assign(null, 'EMPLOYEE') then
  raise exception 'FAIL B7: role_can_assign does not match the approved matrix';
end if;
v_ok := v_ok + 1;

-- B8 helper behaviour with a real member's identity
select m.user_id, m.company_id, m.role into v_member, v_company, v_text
from public.company_members m
join public.companies c on c.id = m.company_id
join public.profiles p on p.id = m.user_id
where m.status = 'ACTIVE' and c.status is distinct from 'SUSPENDED'
  and p.system_role is distinct from 'SUPER_ADMIN'
order by m.joined_at limit 1;
if v_member is null then raise exception 'FAIL B8: no active ordinary member to test with'; end if;
select c.id into v_other from public.companies c
where not exists (select 1 from public.company_members m
                  where m.company_id = c.id and m.user_id = v_member and m.status = 'ACTIVE')
limit 1;
perform set_config('request.jwt.claims',
  json_build_object('sub', v_member, 'role', 'authenticated')::text, true);

set local role authenticated;

if private.company_role(v_company) is distinct from v_text then
  raise exception 'FAIL B8a: company_role returned the wrong role';
end if;
if not private.is_company_member(v_company) then
  raise exception 'FAIL B8b: member not recognised';
end if;
if v_other is not null and (private.company_role(v_other) is not null
                            or private.is_company_member(v_other)) then
  raise exception 'FAIL B8c: non-member treated as a member of another company';
end if;

-- new policies are inert: still no table grants
begin
  perform 1 from public.companies limit 1;
  raise exception 'FAIL B8d: authenticated could read companies directly (grants not removed?)';
exception when insufficient_privilege then null;
end;

-- the user-facing search function works for a signed-in user
perform * from public.search_users('zz');

begin
  perform public.accept_invitation('rehearsal-bogus-token', v_member);
  raise exception 'FAIL B8e: authenticated could call accept_invitation';
exception when insufficient_privilege then null;
end;

reset role;
set local role service_role;
v_text := public.accept_invitation('rehearsal-bogus-token', v_member);
if v_text is distinct from 'INVALID' then
  raise exception 'FAIL B8f: accept_invitation with a bogus token returned %', v_text;
end if;
if public.find_user_id_by_email('nobody-rehearsal@invalid.example') is not null then
  raise exception 'FAIL B8g: find_user_id_by_email matched a bogus address';
end if;
reset role;
v_ok := v_ok + 1;
