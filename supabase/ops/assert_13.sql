-- Assertions for migration 13 (plpgsql statements; wrapped by build_rehearsals.js).
-- Runs inside a DO block that always raises at the end, so every row and table is rolled back.

-- H1 both tables exist with the expected columns
select count(*) into v_n from information_schema.columns
where table_schema = 'public' and table_name = 'okr_cycles'
  and column_name in ('id','company_id','name','start_date','end_date','status','closed_at','created_by','created_at','updated_at');
if v_n <> 10 then raise exception 'FAIL H1a: okr_cycles columns, found %', v_n; end if;
select count(*) into v_n from information_schema.columns
where table_schema = 'public' and table_name = 'objectives'
  and column_name in ('id','company_id','cycle_id','level','department_id','owner_id','parent_id','title','description',
                      'status','health_override','created_by','created_at','updated_at');
if v_n <> 14 then raise exception 'FAIL H1b: objectives columns, found %', v_n; end if;
v_ok := v_ok + 1;

-- H2 RLS on, clients hold no privilege, service_role holds all four
select count(*) into v_n from pg_class
where oid in ('public.okr_cycles'::regclass, 'public.objectives'::regclass) and relrowsecurity;
if v_n <> 2 then raise exception 'FAIL H2a: RLS not enabled on both tables'; end if;
if has_table_privilege('anon', 'public.okr_cycles', 'select,insert,update,delete')
   or has_table_privilege('anon', 'public.objectives', 'select,insert,update,delete')
   or has_table_privilege('authenticated', 'public.okr_cycles', 'select')
   or has_table_privilege('authenticated', 'public.okr_cycles', 'insert')
   or has_table_privilege('authenticated', 'public.okr_cycles', 'update')
   or has_table_privilege('authenticated', 'public.okr_cycles', 'delete')
   or has_table_privilege('authenticated', 'public.objectives', 'select')
   or has_table_privilege('authenticated', 'public.objectives', 'insert')
   or has_table_privilege('authenticated', 'public.objectives', 'update')
   or has_table_privilege('authenticated', 'public.objectives', 'delete') then
  raise exception 'FAIL H2b: a client role holds a table privilege';
end if;
if not (has_table_privilege('service_role', 'public.okr_cycles', 'select,insert,update,delete')
        and has_table_privilege('service_role', 'public.objectives', 'select,insert,update,delete')) then
  raise exception 'FAIL H2c: service_role is missing a privilege';
end if;
v_ok := v_ok + 1;

-- H3 two SELECT-only policies; guard and validation triggers present
select count(*) into v_n from pg_policies
where schemaname = 'public' and tablename in ('okr_cycles', 'objectives') and cmd = 'SELECT';
if v_n <> 2 then raise exception 'FAIL H3a: expected 2 SELECT policies, found %', v_n; end if;
select count(*) into v_n from pg_policies
where schemaname = 'public' and tablename in ('okr_cycles', 'objectives') and cmd <> 'SELECT';
if v_n <> 0 then raise exception 'FAIL H3b: a policy is not SELECT-only'; end if;
select count(*) into v_n from pg_trigger
where not tgisinternal and tgrelid in ('public.okr_cycles'::regclass, 'public.objectives'::regclass)
  and tgname in ('trg_server_only', 'trg_set_updated_at');
if v_n <> 4 then raise exception 'FAIL H3c: expected 4 guard/updated_at triggers, found %', v_n; end if;
select count(*) into v_n from pg_trigger
where not tgisinternal and tgname = 'trg_validate_objective' and tgrelid = 'public.objectives'::regclass;
if v_n <> 1 then raise exception 'FAIL H3d: validation trigger missing'; end if;
v_ok := v_ok + 1;

-- H4 foreign key delete rules, and every foreign key is covered by an index
select count(*) into v_n from pg_constraint
where contype = 'f' and conrelid = 'public.objectives'::regclass
  and ((confrelid = 'public.okr_cycles'::regclass   and confdeltype = 'a')
    or (confrelid = 'public.departments'::regclass  and confdeltype = 'a')
    or (confrelid = 'public.objectives'::regclass   and confdeltype = 'a')
    or (confrelid = 'public.companies'::regclass    and confdeltype = 'c')
    or (confrelid = 'public.profiles'::regclass     and confdeltype = 'n'));
if v_n <> 6 then raise exception 'FAIL H4a: expected 6 objectives foreign keys with the right delete rules, found %', v_n; end if;
select count(*) into v_n from pg_constraint k
where k.contype = 'f' and k.conrelid in ('public.okr_cycles'::regclass, 'public.objectives'::regclass)
  and not exists (select 1 from pg_index i where i.indrelid = k.conrelid and i.indisvalid
                  and (i.indkey::int2[])[0:cardinality(k.conkey)-1] = k.conkey);
if v_n <> 0 then raise exception 'FAIL H4b: % foreign key(s) without a covering index', v_n; end if;
v_ok := v_ok + 1;

-- H5 behaviour on the live data (rolled back): cycles
declare
  v_co uuid; v_usr uuid; v_oth uuid; v_stranger uuid;
  v_cy uuid; v_cy2 uuid; v_cy_other uuid; v_dept uuid; v_dept_other uuid;
  v_a uuid; v_b uuid; v_c uuid; v_x uuid;
begin
  select m.company_id, m.user_id into v_co, v_usr
    from public.company_members m where m.status = 'ACTIVE' order by m.joined_at limit 1;
  if v_co is null then raise exception 'FAIL H5: no active member found to test with'; end if;
  select id into v_oth from public.companies where id <> v_co limit 1;
  if v_oth is null then raise exception 'FAIL H5: no second company found to test with'; end if;
  select p.id into v_stranger from public.profiles p
    where not exists (select 1 from public.company_members m
                      where m.company_id = v_co and m.user_id = p.id and m.status = 'ACTIVE') limit 1;
  if v_stranger is null then raise exception 'FAIL H5: no non-member profile found to test with'; end if;

  -- cycles: valid, and the three CHECKs
  insert into public.okr_cycles (company_id, name, start_date, end_date, created_by)
    values (v_co, 'Rehearsal Q1', date '2027-01-01', date '2027-03-31', v_usr) returning id into v_cy;
  insert into public.okr_cycles (company_id, name, start_date, end_date)
    values (v_co, 'Rehearsal Q2', date '2027-04-01', date '2027-06-30') returning id into v_cy2;
  insert into public.okr_cycles (company_id, name, start_date, end_date)
    values (v_oth, 'Rehearsal other', date '2027-01-01', date '2027-12-31') returning id into v_cy_other;
  begin
    insert into public.okr_cycles (company_id, name, start_date, end_date) values (v_co, 'bad dates', date '2027-03-01', date '2027-03-01');
    raise exception 'FAIL H5a: end_date equal to start_date was accepted';
  exception when check_violation then null; end;
  begin
    insert into public.okr_cycles (company_id, name, start_date, end_date, status) values (v_co, 'closed without time', date '2027-01-01', date '2027-02-01', 'CLOSED');
    raise exception 'FAIL H5b: CLOSED without closed_at was accepted';
  exception when check_violation then null; end;
  begin
    insert into public.okr_cycles (company_id, name, start_date, end_date) values (v_co, 'Rehearsal Q1', date '2028-01-01', date '2028-02-01');
    raise exception 'FAIL H5c: duplicate cycle name in one company was accepted';
  exception when unique_violation then null; end;
  -- the same name in another company is fine
  insert into public.okr_cycles (company_id, name, start_date, end_date) values (v_oth, 'Rehearsal Q1', date '2027-01-01', date '2027-03-31');

  -- objectives: a valid three-level chain
  insert into public.departments (company_id, name) values (v_co, 'Rehearsal dept') returning id into v_dept;
  insert into public.departments (company_id, name) values (v_oth, 'Rehearsal dept other') returning id into v_dept_other;

  insert into public.objectives (company_id, cycle_id, level, owner_id, title)
    values (v_co, v_cy, 'COMPANY', v_usr, 'Company goal') returning id into v_a;
  insert into public.objectives (company_id, cycle_id, level, department_id, owner_id, parent_id, title)
    values (v_co, v_cy, 'DEPARTMENT', v_dept, v_usr, v_a, 'Department goal') returning id into v_b;
  insert into public.objectives (company_id, cycle_id, level, owner_id, parent_id, title)
    values (v_co, v_cy, 'INDIVIDUAL', v_usr, v_b, 'Individual goal') returning id into v_c;

  -- level and department rules
  begin
    insert into public.objectives (company_id, cycle_id, level, title) values (v_co, v_cy, 'DEPARTMENT', 'no dept');
    raise exception 'FAIL H5d: DEPARTMENT objective without a department was accepted';
  exception when check_violation then null; end;
  begin
    insert into public.objectives (company_id, cycle_id, level, department_id, title) values (v_co, v_cy, 'COMPANY', v_dept, 'company with dept');
    raise exception 'FAIL H5e: COMPANY objective with a department was accepted';
  exception when check_violation then null; end;

  -- parent rules: same level, lower level, self, other cycle, other company
  begin
    insert into public.objectives (company_id, cycle_id, level, parent_id, title) values (v_co, v_cy, 'COMPANY', v_a, 'same level parent');
    raise exception 'FAIL H5f: a parent at the same level was accepted';
  exception when check_violation then null; end;
  begin
    update public.objectives set parent_id = v_c where id = v_a;
    raise exception 'FAIL H5g: a parent at a lower level (loop) was accepted';
  exception when check_violation then null; end;
  begin
    update public.objectives set parent_id = id where id = v_a;
    raise exception 'FAIL H5h: an objective was made its own parent';
  exception when check_violation then null; end;
  begin
    insert into public.objectives (company_id, cycle_id, level, department_id, parent_id, title) values (v_co, v_cy2, 'DEPARTMENT', v_dept, v_a, 'parent in another cycle');
    raise exception 'FAIL H5i: a parent from another cycle was accepted';
  exception when check_violation then null; end;

  -- tenant isolation: cycle, department, owner and parent must belong to the same company
  begin
    insert into public.objectives (company_id, cycle_id, level, title) values (v_co, v_cy_other, 'COMPANY', 'foreign cycle');
    raise exception 'FAIL H5j: a cycle from another company was accepted';
  exception when check_violation then null; end;
  begin
    insert into public.objectives (company_id, cycle_id, level, department_id, title) values (v_co, v_cy, 'DEPARTMENT', v_dept_other, 'foreign dept');
    raise exception 'FAIL H5k: a department from another company was accepted';
  exception when check_violation then null; end;
  begin
    insert into public.objectives (company_id, cycle_id, level, owner_id, title) values (v_co, v_cy, 'INDIVIDUAL', v_stranger, 'foreign owner');
    raise exception 'FAIL H5l: an owner who is not a member was accepted';
  exception when check_violation then null; end;
  insert into public.objectives (company_id, cycle_id, level, title) values (v_oth, v_cy_other, 'COMPANY', 'other company goal') returning id into v_x;
  begin
    insert into public.objectives (company_id, cycle_id, level, department_id, parent_id, title) values (v_co, v_cy, 'DEPARTMENT', v_dept, v_x, 'foreign parent');
    raise exception 'FAIL H5m: a parent from another company was accepted';
  exception when check_violation then null; end;

  -- field limits
  begin
    insert into public.objectives (company_id, cycle_id, level, title) values (v_co, v_cy, 'COMPANY', '   ');
    raise exception 'FAIL H5n: a blank title was accepted';
  exception when check_violation then null; end;
  begin
    insert into public.objectives (company_id, cycle_id, level, title, status) values (v_co, v_cy, 'COMPANY', 'bad status', 'DONE');
    raise exception 'FAIL H5o: an unknown status was accepted';
  exception when check_violation then null; end;
  begin
    insert into public.objectives (company_id, cycle_id, level, title, health_override) values (v_co, v_cy, 'COMPANY', 'bad health', 'GREAT');
    raise exception 'FAIL H5p: an unknown health value was accepted';
  exception when check_violation then null; end;

  -- immutable fields
  begin
    update public.objectives set level = 'INDIVIDUAL' where id = v_a;
    raise exception 'FAIL H5q: level was changed';
  exception when check_violation then null; end;
  begin
    update public.objectives set cycle_id = v_cy2 where id = v_a;
    raise exception 'FAIL H5r: cycle was changed';
  exception when check_violation then null; end;
  begin
    update public.objectives set company_id = v_oth where id = v_a;
    raise exception 'FAIL H5s: company was changed';
  exception when check_violation then null; end;

  -- ordinary edits still work
  update public.objectives set title = 'Company goal (edited)', status = 'ACTIVE', health_override = 'AT_RISK' where id = v_a;

  -- referenced rows cannot be deleted from under their children
  begin
    delete from public.objectives where id = v_a;
    raise exception 'FAIL H5t: a parent with children was deleted';
  exception when foreign_key_violation then null; end;
  begin
    delete from public.okr_cycles where id = v_cy;
    raise exception 'FAIL H5u: a cycle with objectives was deleted';
  exception when foreign_key_violation then null; end;
  begin
    delete from public.departments where id = v_dept;
    raise exception 'FAIL H5v: a department with objectives was deleted';
  exception when foreign_key_violation then null; end;

  -- a leaf can be deleted, and then its parent can
  delete from public.objectives where id = v_c;
  delete from public.objectives where id = v_b;
  delete from public.objectives where id = v_a;
  select count(*) into v_n from public.objectives where cycle_id = v_cy;
  if v_n <> 0 then raise exception 'FAIL H5w: objectives remain after deleting leaf to root, found %', v_n; end if;

  -- a client role cannot write
  set local role authenticated;
  begin
    insert into public.objectives (company_id, cycle_id, level, title) values (v_co, v_cy, 'COMPANY', 'client write');
    reset role;
    raise exception 'FAIL H5x: authenticated inserted an objective';
  exception when insufficient_privilege then reset role; end;
  reset role;
end;
v_ok := v_ok + 1;

-- H6 nothing existing changed: row counts of the core tables
select count(*) into v_n from public.objectives;
if v_n <> 1 then
  -- one leftover is the other-company goal inserted above; it is rolled back with the rest
  raise exception 'FAIL H6a: unexpected objective count %', v_n;
end if;
v_ok := v_ok + 1;
