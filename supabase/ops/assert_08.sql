-- Assertions for migration 08 (plpgsql statements; wrapped by build_rehearsals.js).
-- Everything runs inside a DO block that always raises at the end, so the
-- deliberate updates and deletes below are rolled back with the rest.

-- D1 all 18 CHECK constraints exist and are validated
select count(*) into v_n from pg_constraint
where contype = 'c' and convalidated and connamespace = 'public'::regnamespace
  and conname in (
    'tasks_status_check', 'tasks_priority_check', 'subtasks_status_check',
    'projects_priority_check', 'projects_status_check',
    'company_members_role_check', 'company_members_status_check',
    'invitations_role_check', 'invitations_status_check',
    'leaves_status_check', 'leaves_leave_type_check',
    'company_verifications_status_check',
    'companies_status_check', 'companies_company_type_check',
    'chats_type_check', 'chats_category_check',
    'project_members_role_check', 'profile_connections_status_check');
if v_n <> 18 then raise exception 'FAIL D1: expected 18 CHECK constraints, found %', v_n; end if;
v_ok := v_ok + 1;

-- D2 each family rejects a bad value and accepts a good one (existing rows, rolled back)
select id into v_member from public.tasks limit 1;
if v_member is not null then
  begin
    update public.tasks set priority = 'urgent' where id = v_member;
    raise exception 'FAIL D2a: task priority urgent accepted';
  exception when check_violation then null;
  end;
  begin
    update public.tasks set status = 'DONE' where id = v_member;
    raise exception 'FAIL D2b: task status DONE accepted';
  exception when check_violation then null;
  end;
  update public.tasks set priority = 'high', status = 'REVIEW' where id = v_member;
end if;
begin
  update public.projects set status = 'ON_HOLD' where id = (select id from public.projects limit 1);
  raise exception 'FAIL D2c: project status ON_HOLD accepted';
exception when check_violation then null;
end;
update public.projects set status = 'COMPLETED', priority = 'HIGH' where id = (select id from public.projects limit 1);
begin
  -- not an Owner row: private.protect_owner_membership guards those first
  update public.company_members set role = 'SUPERUSER' where id = (select id from public.company_members where role <> 'OWNER' limit 1);
  raise exception 'FAIL D2d: member role SUPERUSER accepted';
exception when check_violation then null;
end;
begin
  update public.companies set company_type = 'SPACESHIP' where id = (select id from public.companies limit 1);
  raise exception 'FAIL D2e: company type SPACESHIP accepted';
exception when check_violation then null;
end;
begin
  update public.chats set category = 'SECRET' where id = (select id from public.chats limit 1);
  raise exception 'FAIL D2f: chat category SECRET accepted';
exception when check_violation then null;
end;
v_ok := v_ok + 1;

-- D3 the duplicate project_members foreign key is gone, one remains
select count(*) into v_n from pg_constraint
where contype = 'f' and conrelid = 'public.project_members'::regclass
  and confrelid = 'public.profiles'::regclass;
if v_n <> 1 then raise exception 'FAIL D3: expected 1 project_members -> profiles key, found %', v_n; end if;
v_ok := v_ok + 1;

-- D4 delete rules: authorship columns may be NULL and the keys clear them
select count(*) into v_n from information_schema.columns
where table_schema = 'public' and is_nullable = 'YES' and column_name = 'created_by'
  and table_name in ('tasks', 'projects');
if v_n <> 2 then raise exception 'FAIL D4a: created_by is still NOT NULL'; end if;
select count(*) into v_n from pg_constraint
where contype = 'f' and confdeltype = 'n'
  and conname in ('tasks_created_by_fkey', 'projects_created_by_fkey', 'leaves_reviewed_by_fkey');
if v_n <> 3 then raise exception 'FAIL D4b: expected 3 SET NULL keys, found %', v_n; end if;
update public.tasks set created_by = null where id = (select id from public.tasks limit 1);
v_ok := v_ok + 1;

-- D5 composite keys exist, replaced the single-column ones, and no duplicate relationship is left
select count(*) into v_n from pg_constraint
where contype = 'f' and conname in ('tasks_project_company_fkey', 'subtasks_task_company_fkey') and confdeltype = 'c';
if v_n <> 2 then raise exception 'FAIL D5a: expected 2 composite cascade keys, found %', v_n; end if;
select count(*) into v_n from pg_constraint
where contype = 'f' and conname in ('tasks_project_id_fkey', 'subtasks_task_id_fkey');
if v_n <> 0 then raise exception 'FAIL D5b: an old single-column key is still there'; end if;
select count(*) into v_n from pg_constraint
where contype = 'f' and conrelid = 'public.tasks'::regclass and confrelid = 'public.projects'::regclass;
if v_n <> 1 then raise exception 'FAIL D5c: tasks -> projects must have exactly one key, found %', v_n; end if;
select count(*) into v_n from pg_constraint
where contype = 'f' and conrelid = 'public.subtasks'::regclass and confrelid = 'public.tasks'::regclass;
if v_n <> 1 then raise exception 'FAIL D5d: subtasks -> tasks must have exactly one key, found %', v_n; end if;
v_ok := v_ok + 1;

-- D6 a task cannot be moved to another company, nor a subtask
select id into v_other from public.companies
where id <> (select company_id from public.tasks limit 1) limit 1;
if v_other is not null then
  begin
    update public.tasks set company_id = v_other where id = (select id from public.tasks where project_id is not null limit 1);
    raise exception 'FAIL D6a: a task moved to another company while keeping its project';
  exception when foreign_key_violation then null;
  end;
  if exists (select 1 from public.subtasks) then
    begin
      update public.subtasks set company_id = v_other where id = (select id from public.subtasks limit 1);
      raise exception 'FAIL D6b: a subtask moved to another company while keeping its task';
    exception when foreign_key_violation then null;
    end;
  end if;
end if;
v_ok := v_ok + 1;

-- D7 cascades still work through the composite keys
select id into v_company from public.projects
where id in (select project_id from public.tasks where project_id is not null) limit 1;
if v_company is not null then
  delete from public.projects where id = v_company;
  select count(*) into v_n from public.tasks where project_id = v_company;
  if v_n <> 0 then raise exception 'FAIL D7a: tasks survived their project'; end if;
end if;
select id into v_member from public.tasks where id in (select task_id from public.subtasks) limit 1;
if v_member is not null then
  delete from public.tasks where id = v_member;
  select count(*) into v_n from public.subtasks where task_id = v_member;
  if v_n <> 0 then raise exception 'FAIL D7b: subtasks survived their task'; end if;
end if;
v_ok := v_ok + 1;
