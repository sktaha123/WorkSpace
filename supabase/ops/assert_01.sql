-- Assertions for migration 01 (plpgsql statements; wrapped by build_rehearsals.js).
-- Each check either passes silently (v_ok + 1) or raises 'FAIL <id>: ...'.

-- A1 private schema exists
if not exists (select 1 from pg_namespace where nspname = 'private') then
  raise exception 'FAIL A1: schema private missing';
end if;
v_ok := v_ok + 1;

-- A2 no client has table-level privileges on any public table
select count(*) into v_n
from pg_class c join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public' and c.relkind in ('r', 'p')
  and (has_table_privilege('anon', c.oid, 'select,insert,update,delete,truncate,references,trigger')
    or has_table_privilege('authenticated', c.oid, 'select,insert,update,delete,truncate,references,trigger'));
if v_n <> 0 then
  raise exception 'FAIL A2: % public tables still grant table privileges to anon/authenticated', v_n;
end if;
v_ok := v_ok + 1;

-- A3 narrow profiles column grants (temporary, removed in 03)
if not has_column_privilege('anon', 'public.profiles', 'username', 'select')
   or has_column_privilege('anon', 'public.profiles', 'phone', 'select')
   or has_column_privilege('anon', 'public.profiles', 'username', 'update') then
  raise exception 'FAIL A3a: anon column grants on profiles are wrong';
end if;
if not has_column_privilege('authenticated', 'public.profiles', 'system_role', 'select')
   or not has_column_privilege('authenticated', 'public.profiles', 'name', 'update')
   or has_column_privilege('authenticated', 'public.profiles', 'phone', 'select')
   or has_column_privilege('authenticated', 'public.profiles', 'bio', 'update') then
  raise exception 'FAIL A3b: authenticated column grants on profiles are wrong';
end if;
v_ok := v_ok + 1;

-- A4 no public function is executable by anon, authenticated or PUBLIC; service_role can run all
select count(*) into v_n
from pg_proc p
where p.pronamespace = 'public'::regnamespace and p.prokind = 'f'
  and (has_function_privilege('anon', p.oid, 'execute')
    or has_function_privilege('authenticated', p.oid, 'execute'));
if v_n <> 0 then
  raise exception 'FAIL A4a: % public functions are still executable by anon/authenticated', v_n;
end if;
select count(*) into v_n
from pg_proc p
cross join lateral aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
where p.pronamespace = 'public'::regnamespace and p.prokind = 'f'
  and a.grantee = 0 and a.privilege_type = 'EXECUTE';
if v_n <> 0 then
  raise exception 'FAIL A4b: % public functions still grant EXECUTE to PUBLIC', v_n;
end if;
select count(*) into v_n
from pg_proc p
where p.pronamespace = 'public'::regnamespace and p.prokind = 'f'
  and not has_function_privilege('service_role', p.oid, 'execute');
if v_n <> 0 then
  raise exception 'FAIL A4c: % public functions are not executable by service_role', v_n;
end if;
v_ok := v_ok + 1;

-- A5 policies: only the 4 profiles policies remain from the old set
select count(*) into v_n from pg_policies where schemaname = 'public' and tablename <> 'profiles';
if v_n <> 0 then
  raise exception 'FAIL A5a: % old policies remain on non-profile tables', v_n;
end if;
select count(*) into v_n from pg_policies where schemaname = 'public' and tablename = 'profiles';
if v_n <> 4 then
  raise exception 'FAIL A5b: expected 4 profiles policies, found %', v_n;
end if;
v_ok := v_ok + 1;

-- A6 guard triggers exist
select count(*) into v_n from pg_trigger
where not tgisinternal and tgname in ('trg_guard_profile', 'trg_guard_company');
if v_n <> 2 then raise exception 'FAIL A6a: guard triggers missing (found %)', v_n; end if;
select count(*) into v_n from pg_trigger where not tgisinternal and tgname = 'trg_server_only';
if v_n <> 3 then raise exception 'FAIL A6b: expected 3 trg_server_only triggers, found %', v_n; end if;
v_ok := v_ok + 1;

-- A7 system_role constraint
if not exists (select 1 from pg_constraint where conname = 'profiles_system_role_check') then
  raise exception 'FAIL A7: profiles_system_role_check missing';
end if;
v_ok := v_ok + 1;

-- A8 behaviour as the real roles. Use a normal (non Super Admin) user.
select id into v_user from public.profiles
where coalesce(system_role, 'USER') <> 'SUPER_ADMIN' order by created_at limit 1;
if v_user is null then raise exception 'FAIL A8: no ordinary profile to test with'; end if;
perform set_config('request.jwt.claims',
  json_build_object('sub', v_user, 'role', 'authenticated')::text, true);

set local role authenticated;

begin
  update public.profiles set system_role = 'SUPER_ADMIN' where id = v_user;
  raise exception 'FAIL A8a: an authenticated user could set system_role (or the row was not updatable: inspect)';
exception when insufficient_privilege then null;
end;

begin
  insert into public.invitations default values;
  raise exception 'FAIL A8b: an authenticated user could insert an invitation';
exception when insufficient_privilege then null;
end;

begin
  perform 1 from public.tasks limit 1;
  raise exception 'FAIL A8c: an authenticated user could read tasks';
exception when insufficient_privilege then null;
end;

-- the current client still needs these columns
perform id, username, name, system_role from public.profiles limit 1;

reset role;
set local role anon;

begin
  perform phone from public.profiles limit 1;
  raise exception 'FAIL A8d: anon could read profiles.phone';
exception when insufficient_privilege then null;
end;
perform id, username from public.profiles limit 1;

reset role;
set local role service_role;
-- the server must still be able to write protected columns
update public.profiles set system_role = system_role, followers_count = followers_count where id = v_user;
reset role;
v_ok := v_ok + 1;
