-- Assertions for migration 07 (plpgsql statements; wrapped by build_rehearsals.js).
-- Everything here runs inside a DO block that always raises at the end, so any
-- rows it inserts or deletes are rolled back with the rest.

-- C1 both tables exist with the columns the server uses
select count(*) into v_n from information_schema.columns
where table_schema = 'public' and table_name = 'task_comments'
  and column_name in ('id', 'task_id', 'user_id', 'content', 'created_at');
if v_n <> 5 then raise exception 'FAIL C1a: task_comments columns, found %', v_n; end if;
select count(*) into v_n from information_schema.columns
where table_schema = 'public' and table_name = 'task_files'
  and column_name in ('id', 'task_id', 'file_name', 'file_path', 'file_type', 'file_size', 'uploaded_by', 'uploaded_at');
if v_n <> 8 then raise exception 'FAIL C1b: task_files columns, found %', v_n; end if;
v_ok := v_ok + 1;

-- C2 RLS enabled on both
select count(*) into v_n from pg_class
where oid in ('public.task_comments'::regclass, 'public.task_files'::regclass) and relrowsecurity;
if v_n <> 2 then raise exception 'FAIL C2: RLS not enabled on both tables'; end if;
v_ok := v_ok + 1;

-- C3 clients hold no privileges; service_role holds all four
if has_table_privilege('anon', 'public.task_comments', 'select,insert,update,delete')
   or has_table_privilege('authenticated', 'public.task_comments', 'select')
   or has_table_privilege('authenticated', 'public.task_comments', 'insert')
   or has_table_privilege('authenticated', 'public.task_comments', 'update')
   or has_table_privilege('authenticated', 'public.task_comments', 'delete')
   or has_table_privilege('anon', 'public.task_files', 'select')
   or has_table_privilege('authenticated', 'public.task_files', 'select')
   or has_table_privilege('authenticated', 'public.task_files', 'insert')
   or has_table_privilege('authenticated', 'public.task_files', 'update')
   or has_table_privilege('authenticated', 'public.task_files', 'delete') then
  raise exception 'FAIL C3a: a client role holds a table privilege';
end if;
if not (has_table_privilege('service_role', 'public.task_comments', 'select')
        and has_table_privilege('service_role', 'public.task_comments', 'insert')
        and has_table_privilege('service_role', 'public.task_comments', 'update')
        and has_table_privilege('service_role', 'public.task_comments', 'delete')
        and has_table_privilege('service_role', 'public.task_files', 'select')
        and has_table_privilege('service_role', 'public.task_files', 'insert')
        and has_table_privilege('service_role', 'public.task_files', 'update')
        and has_table_privilege('service_role', 'public.task_files', 'delete')) then
  raise exception 'FAIL C3b: service_role is missing a privilege';
end if;
v_ok := v_ok + 1;

-- C4 foreign keys: cascade from the task, authorship kept on user delete
select count(*) into v_n from pg_constraint
where contype = 'f' and conrelid in ('public.task_comments'::regclass, 'public.task_files'::regclass)
  and ((confrelid = 'public.tasks'::regclass and confdeltype = 'c')
    or (confrelid = 'public.profiles'::regclass and confdeltype = 'n'));
if v_n <> 4 then raise exception 'FAIL C4: expected 4 foreign keys with the right delete rules, found %', v_n; end if;
v_ok := v_ok + 1;

-- C5 exactly two new policies, both SELECT-only
select count(*) into v_n from pg_policies
where schemaname = 'public' and tablename in ('task_comments', 'task_files');
if v_n <> 2 then raise exception 'FAIL C5a: expected 2 policies, found %', v_n; end if;
select count(*) into v_n from pg_policies
where schemaname = 'public' and tablename in ('task_comments', 'task_files') and cmd <> 'SELECT';
if v_n <> 0 then raise exception 'FAIL C5b: a policy is not SELECT-only'; end if;
v_ok := v_ok + 1;

-- C6 server-only write guard on both tables
select count(*) into v_n from pg_trigger
where tgname = 'trg_server_only' and not tgisinternal
  and tgrelid in ('public.task_comments'::regclass, 'public.task_files'::regclass);
if v_n <> 2 then raise exception 'FAIL C6: expected 2 trg_server_only triggers, found %', v_n; end if;
v_ok := v_ok + 1;

-- C7 behaviour, using one existing task and profile (rolled back with everything else)
select id into v_company from public.tasks limit 1;          -- v_company holds a task id here
select id into v_user from public.profiles limit 1;
if v_company is not null and v_user is not null then
  insert into public.task_comments (task_id, user_id, content) values (v_company, v_user, 'rehearsal comment');
  insert into public.task_files (task_id, file_name, file_path, file_type, file_size, uploaded_by)
    values (v_company, 'a.png', 'proof/x/y/a.png', 'image/png', 1234, v_user);

  begin
    insert into public.task_comments (task_id, user_id, content) values (v_company, v_user, '   ');
    raise exception 'FAIL C7a: a blank comment was accepted';
  exception when check_violation then null;
  end;
  begin
    insert into public.task_files (task_id, file_name, file_path, file_size) values (v_company, 'b.png', 'p', 99999999);
    raise exception 'FAIL C7b: an oversize file record was accepted';
  exception when check_violation then null;
  end;

  -- a client role cannot write (no privilege), and cannot even read yet
  set local role authenticated;
  begin
    insert into public.task_comments (task_id, user_id, content) values (v_company, v_user, 'client write');
    reset role;
    raise exception 'FAIL C7c: authenticated inserted a comment';
  exception when insufficient_privilege then reset role;
  end;
  reset role;

  -- deleting the task removes its comments and files
  delete from public.tasks where id = v_company;
  select count(*) into v_n from public.task_comments where task_id = v_company;
  if v_n <> 0 then raise exception 'FAIL C7d: comments survived their task'; end if;
  select count(*) into v_n from public.task_files where task_id = v_company;
  if v_n <> 0 then raise exception 'FAIL C7e: files survived their task'; end if;
end if;
v_ok := v_ok + 1;
