-- Assertions for migration 14 (plpgsql statements; wrapped by build_rehearsals.js).
-- Runs inside a DO block that always raises at the end, so every row, table and view is rolled back.

-- I1 tables, views and columns exist
select count(*) into v_n from information_schema.columns
where table_schema = 'public' and table_name = 'key_results'
  and column_name in ('id','company_id','objective_id','owner_id','title','type','start_value','target_value',
                      'current_value','unit','weight','due_date','created_by','created_at','updated_at');
if v_n <> 15 then raise exception 'FAIL I1a: key_results columns, found %', v_n; end if;
select count(*) into v_n from information_schema.columns
where table_schema = 'public' and table_name = 'okr_checkins'
  and column_name in ('id','company_id','key_result_id','user_id','value','note','confidence','created_at');
if v_n <> 8 then raise exception 'FAIL I1b: okr_checkins columns, found %', v_n; end if;
select count(*) into v_n from information_schema.views
where table_schema = 'public' and table_name in ('key_result_progress', 'objective_progress');
if v_n <> 2 then raise exception 'FAIL I1c: expected 2 views, found %', v_n; end if;
v_ok := v_ok + 1;

-- I2 RLS on; clients hold nothing on tables or views; service_role holds what it needs
select count(*) into v_n from pg_class
where oid in ('public.key_results'::regclass, 'public.okr_checkins'::regclass) and relrowsecurity;
if v_n <> 2 then raise exception 'FAIL I2a: RLS not enabled on both tables'; end if;
if has_table_privilege('anon', 'public.key_results', 'select,insert,update,delete')
   or has_table_privilege('anon', 'public.okr_checkins', 'select,insert,update,delete')
   or has_table_privilege('authenticated', 'public.key_results', 'select,insert,update,delete')
   or has_table_privilege('authenticated', 'public.okr_checkins', 'select,insert,update,delete')
   or has_table_privilege('authenticated', 'public.key_result_progress', 'select')
   or has_table_privilege('authenticated', 'public.objective_progress', 'select')
   or has_table_privilege('anon', 'public.key_result_progress', 'select')
   or has_table_privilege('anon', 'public.objective_progress', 'select') then
  raise exception 'FAIL I2b: a client role holds a privilege on a table or view';
end if;
if not (has_table_privilege('service_role', 'public.key_results', 'select,insert,update,delete')
        and has_table_privilege('service_role', 'public.okr_checkins', 'select,insert,update,delete')
        and has_table_privilege('service_role', 'public.key_result_progress', 'select')
        and has_table_privilege('service_role', 'public.objective_progress', 'select')) then
  raise exception 'FAIL I2c: service_role is missing a privilege';
end if;
v_ok := v_ok + 1;

-- I3 policies, triggers, foreign key rules and index coverage
select count(*) into v_n from pg_policies
where schemaname = 'public' and tablename in ('key_results', 'okr_checkins') and cmd = 'SELECT';
if v_n <> 2 then raise exception 'FAIL I3a: expected 2 SELECT policies, found %', v_n; end if;
select count(*) into v_n from pg_policies
where schemaname = 'public' and tablename in ('key_results', 'okr_checkins') and cmd <> 'SELECT';
if v_n <> 0 then raise exception 'FAIL I3b: a policy is not SELECT-only'; end if;
select count(*) into v_n from pg_trigger
where not tgisinternal and tgrelid in ('public.key_results'::regclass, 'public.okr_checkins'::regclass)
  and tgname in ('trg_server_only', 'trg_set_updated_at', 'trg_validate_key_result', 'trg_validate_checkin',
                 'trg_apply_checkin', 'trg_checkin_append_only');
if v_n <> 7 then raise exception 'FAIL I3c: expected 7 triggers, found %', v_n; end if;
select count(*) into v_n from pg_constraint
where contype = 'f' and conrelid in ('public.key_results'::regclass, 'public.okr_checkins'::regclass)
  and ((confrelid = 'public.objectives'::regclass   and confdeltype = 'a')
    or (confrelid = 'public.key_results'::regclass  and confdeltype = 'a')
    or (confrelid = 'public.companies'::regclass    and confdeltype = 'c')
    or (confrelid = 'public.profiles'::regclass     and confdeltype = 'n'));
if v_n <> 7 then raise exception 'FAIL I3d: expected 7 foreign keys with the right delete rules, found %', v_n; end if;
select count(*) into v_n from pg_constraint k
where k.contype = 'f' and k.conrelid in ('public.key_results'::regclass, 'public.okr_checkins'::regclass)
  and not exists (select 1 from pg_index i where i.indrelid = k.conrelid and i.indisvalid
                  and (i.indkey::int2[])[0:cardinality(k.conkey)-1] = k.conkey);
if v_n <> 0 then raise exception 'FAIL I3e: % foreign key(s) without a covering index', v_n; end if;
v_ok := v_ok + 1;

-- I4 behaviour on live data (rolled back): formula, weights, types, health, integrity
declare
  v_co uuid; v_usr uuid; v_oth uuid; v_stranger uuid;
  v_cy uuid; v_cy_past uuid; v_cy_other uuid;
  v_o uuid; v_o_past uuid; v_o_empty uuid; v_o_other uuid; v_o_cap uuid;
  v_k1 uuid; v_k2 uuid; v_k3 uuid; v_kb uuid; v_kp uuid; v_kx uuid;
  v_pct numeric; v_ach numeric; v_cnt int; v_h text; v_d text; v_cur numeric; v_i int;
begin
  select m.company_id, m.user_id into v_co, v_usr
    from public.company_members m where m.status = 'ACTIVE' order by m.joined_at limit 1;
  if v_co is null then raise exception 'FAIL I4: no active member found to test with'; end if;
  select id into v_oth from public.companies where id <> v_co limit 1;
  if v_oth is null then raise exception 'FAIL I4: no second company found'; end if;
  select p.id into v_stranger from public.profiles p
    where not exists (select 1 from public.company_members m
                      where m.company_id = v_co and m.user_id = p.id and m.status = 'ACTIVE') limit 1;
  if v_stranger is null then raise exception 'FAIL I4: no non-member profile found'; end if;

  insert into public.okr_cycles (company_id, name, start_date, end_date) values (v_co, 'R14 future', date '2099-01-01', date '2099-12-31') returning id into v_cy;
  insert into public.okr_cycles (company_id, name, start_date, end_date) values (v_co, 'R14 past',   date '2020-01-01', date '2020-12-31') returning id into v_cy_past;
  insert into public.okr_cycles (company_id, name, start_date, end_date) values (v_oth, 'R14 other', date '2099-01-01', date '2099-12-31') returning id into v_cy_other;
  insert into public.objectives (company_id, cycle_id, level, owner_id, title) values (v_co, v_cy, 'COMPANY', v_usr, 'R14 objective') returning id into v_o;
  insert into public.objectives (company_id, cycle_id, level, owner_id, title) values (v_co, v_cy_past, 'COMPANY', v_usr, 'R14 past objective') returning id into v_o_past;
  insert into public.objectives (company_id, cycle_id, level, owner_id, title) values (v_co, v_cy, 'COMPANY', v_usr, 'R14 empty objective') returning id into v_o_empty;
  insert into public.objectives (company_id, cycle_id, level, owner_id, title) values (v_co, v_cy, 'COMPANY', v_usr, 'R14 cap objective') returning id into v_o_cap;
  insert into public.objectives (company_id, cycle_id, level, title) values (v_oth, v_cy_other, 'COMPANY', 'R14 other company objective') returning id into v_o_other;

  -- an objective with no key results: progress 0, no health
  select progress_pct, key_result_count, derived_health, health into v_pct, v_cnt, v_d, v_h from public.objective_progress where objective_id = v_o_empty;
  if v_pct <> 0 or v_cnt <> 0 or v_d is not null or v_h is not null then
    raise exception 'FAIL I4a: empty objective should be 0 progress, 0 key results, no health (got %, %, %, %)', v_pct, v_cnt, v_d, v_h;
  end if;

  -- current_value defaults to start_value
  insert into public.key_results (company_id, objective_id, owner_id, title, type, start_value, target_value)
    values (v_co, v_o, v_usr, 'k1 numeric 0 to 100', 'NUMERIC', 0, 100) returning id into v_k1;
  select current_value into v_cur from public.key_results where id = v_k1;
  if v_cur <> 0 then raise exception 'FAIL I4b: current_value should default to start_value, got %', v_cur; end if;

  -- a check-in moves current_value in the same transaction, and progress follows
  insert into public.okr_checkins (company_id, key_result_id, user_id, value, note, confidence)
    values (v_co, v_k1, v_usr, 50, 'halfway', 'ON_TRACK');
  select current_value into v_cur from public.key_results where id = v_k1;
  select progress_pct, achieved_pct into v_pct, v_ach from public.key_result_progress where key_result_id = v_k1;
  if v_cur <> 50 or v_pct <> 50 or v_ach <> 50 then raise exception 'FAIL I4c: after a check-in of 50 got current %, progress %, achieved %', v_cur, v_pct, v_ach; end if;

  -- weighted average: k1 at 50 (weight 1) and k2 at 100 (weight 3) gives 87.5
  insert into public.key_results (company_id, objective_id, title, type, start_value, target_value, weight)
    values (v_co, v_o, 'k2 weighted', 'NUMERIC', 0, 10, 3) returning id into v_k2;
  insert into public.okr_checkins (company_id, key_result_id, value) values (v_co, v_k2, 10);
  select progress_pct, key_result_count into v_pct, v_cnt from public.objective_progress where objective_id = v_o;
  if v_pct <> 87.50 or v_cnt <> 2 then raise exception 'FAIL I4d: weighted progress should be 87.50 over 2 key results, got % over %', v_pct, v_cnt; end if;

  -- over-achievement: raw figure above 100, bar capped; moving backwards: raw below 0, bar floored
  insert into public.okr_checkins (company_id, key_result_id, value) values (v_co, v_k1, 150);
  select progress_pct, achieved_pct into v_pct, v_ach from public.key_result_progress where key_result_id = v_k1;
  if v_pct <> 100 or v_ach <> 150 then raise exception 'FAIL I4e: over-achievement should show bar 100 and raw 150, got % and %', v_pct, v_ach; end if;
  insert into public.okr_checkins (company_id, key_result_id, value) values (v_co, v_k1, -20);
  select progress_pct, achieved_pct into v_pct, v_ach from public.key_result_progress where key_result_id = v_k1;
  if v_pct <> 0 or v_ach <> -20 then raise exception 'FAIL I4f: backwards should show bar 0 and raw -20, got % and %', v_pct, v_ach; end if;

  -- decreasing target (start 8, target 4, now 6 gives 50)
  insert into public.key_results (company_id, objective_id, title, type, start_value, target_value, current_value)
    values (v_co, v_o, 'k3 decrease', 'NUMERIC', 8, 4, 6) returning id into v_k3;
  select progress_pct into v_pct from public.key_result_progress where key_result_id = v_k3;
  if v_pct <> 50 then raise exception 'FAIL I4g: decreasing target should give 50, got %', v_pct; end if;

  -- BINARY and PERCENT
  insert into public.key_results (company_id, objective_id, title, type, start_value, target_value)
    values (v_co, v_o, 'kb binary', 'BINARY', 0, 1) returning id into v_kb;
  insert into public.okr_checkins (company_id, key_result_id, value) values (v_co, v_kb, 1);
  select progress_pct into v_pct from public.key_result_progress where key_result_id = v_kb;
  if v_pct <> 100 then raise exception 'FAIL I4h: a done binary key result should be 100, got %', v_pct; end if;
  begin
    insert into public.okr_checkins (company_id, key_result_id, value) values (v_co, v_kb, 2);
    raise exception 'FAIL I4i: a binary check-in of 2 was accepted';
  exception when check_violation then null; end;
  insert into public.key_results (company_id, objective_id, title, type, start_value, target_value)
    values (v_co, v_o, 'kp percent', 'PERCENT', 0, 100) returning id into v_kp;
  begin
    insert into public.okr_checkins (company_id, key_result_id, value) values (v_co, v_kp, 120);
    raise exception 'FAIL I4j: a percent check-in of 120 was accepted';
  exception when check_violation then null; end;

  -- key result rules
  begin
    insert into public.key_results (company_id, objective_id, title, type, start_value, target_value) values (v_co, v_o, 'same', 'NUMERIC', 5, 5);
    raise exception 'FAIL I4k: target equal to start was accepted';
  exception when check_violation then null; end;
  begin
    insert into public.key_results (company_id, objective_id, title, type, start_value, target_value, weight) values (v_co, v_o, 'w0', 'NUMERIC', 0, 1, 0);
    raise exception 'FAIL I4l: weight 0 was accepted';
  exception when check_violation then null; end;
  begin
    insert into public.key_results (company_id, objective_id, title, type, start_value, target_value) values (v_co, v_o, 'bad pct', 'PERCENT', 0, 150);
    raise exception 'FAIL I4m: a PERCENT target of 150 was accepted';
  exception when check_violation then null; end;
  begin
    insert into public.key_results (company_id, objective_id, title, type, start_value, target_value) values (v_co, v_o, 'bad bin', 'BINARY', 0, 5);
    raise exception 'FAIL I4n: a BINARY target of 5 was accepted';
  exception when check_violation then null; end;
  begin
    insert into public.key_results (company_id, objective_id, title, type, start_value, target_value) values (v_co, v_o, '  ', 'NUMERIC', 0, 1);
    raise exception 'FAIL I4o: a blank title was accepted';
  exception when check_violation then null; end;

  -- tenant isolation
  begin
    insert into public.key_results (company_id, objective_id, title, type, start_value, target_value) values (v_co, v_o_other, 'foreign objective', 'NUMERIC', 0, 1);
    raise exception 'FAIL I4p: an objective from another company was accepted';
  exception when check_violation then null; end;
  begin
    insert into public.key_results (company_id, objective_id, owner_id, title, type, start_value, target_value) values (v_co, v_o, v_stranger, 'foreign owner', 'NUMERIC', 0, 1);
    raise exception 'FAIL I4q: an owner who is not a member was accepted';
  exception when check_violation then null; end;
  begin
    insert into public.okr_checkins (company_id, key_result_id, value) values (v_oth, v_k1, 1);
    raise exception 'FAIL I4r: a check-in naming another company was accepted';
  exception when check_violation then null; end;
  begin
    insert into public.okr_checkins (company_id, key_result_id, user_id, value) values (v_co, v_k1, v_stranger, 1);
    raise exception 'FAIL I4s: a check-in by a non-member was accepted';
  exception when check_violation then null; end;

  -- immutable fields; ordinary edits still work
  begin
    update public.key_results set type = 'PERCENT' where id = v_k1;
    raise exception 'FAIL I4t: type was changed';
  exception when check_violation then null; end;
  begin
    update public.key_results set objective_id = v_o_empty where id = v_k1;
    raise exception 'FAIL I4u: objective was changed';
  exception when check_violation then null; end;
  begin
    update public.key_results set company_id = v_oth where id = v_k1;
    raise exception 'FAIL I4v: company was changed';
  exception when check_violation then null; end;
  update public.key_results set title = 'k1 renamed', target_value = 200, weight = 2 where id = v_k1;

  -- check-ins are append only; history cannot be deleted from under
  begin
    update public.okr_checkins set value = 1 where key_result_id = v_k1;
    raise exception 'FAIL I4w: a check-in was edited';
  exception when check_violation then null; end;
  begin
    delete from public.key_results where id = v_k1;
    raise exception 'FAIL I4x: a key result with check-ins was deleted';
  exception when foreign_key_violation then null; end;
  begin
    delete from public.objectives where id = v_o;
    raise exception 'FAIL I4y: an objective with key results was deleted';
  exception when foreign_key_violation then null; end;
  insert into public.key_results (company_id, objective_id, title, type, start_value, target_value) values (v_co, v_o, 'no checkins', 'NUMERIC', 0, 1) returning id into v_kx;
  delete from public.key_results where id = v_kx;

  -- cap of 10 key results per objective
  for v_i in 1..10 loop
    insert into public.key_results (company_id, objective_id, title, type, start_value, target_value) values (v_co, v_o_cap, 'cap ' || v_i, 'NUMERIC', 0, 1);
  end loop;
  begin
    insert into public.key_results (company_id, objective_id, title, type, start_value, target_value) values (v_co, v_o_cap, 'cap 11', 'NUMERIC', 0, 1);
    raise exception 'FAIL I4z: an 11th key result was accepted';
  exception when check_violation then null; end;

  -- health: past cycle is 100 percent elapsed
  insert into public.key_results (company_id, objective_id, title, type, start_value, target_value, current_value)
    values (v_co, v_o_past, 'past kr', 'NUMERIC', 0, 100, 0) returning id into v_k1;
  select derived_health, elapsed_pct into v_d, v_pct from public.objective_progress where objective_id = v_o_past;
  if v_d <> 'OFF_TRACK' or v_pct <> 100 then raise exception 'FAIL I5a: 0 percent done in a finished cycle should be OFF_TRACK at 100 elapsed, got % at %', v_d, v_pct; end if;
  insert into public.okr_checkins (company_id, key_result_id, value) values (v_co, v_k1, 80);
  select derived_health into v_d from public.objective_progress where objective_id = v_o_past;
  if v_d <> 'AT_RISK' then raise exception 'FAIL I5b: 80 of 100 elapsed should be AT_RISK, got %', v_d; end if;
  insert into public.okr_checkins (company_id, key_result_id, value) values (v_co, v_k1, 95);
  select derived_health into v_d from public.objective_progress where objective_id = v_o_past;
  if v_d <> 'ON_TRACK' then raise exception 'FAIL I5c: 95 of 100 elapsed should be ON_TRACK, got %', v_d; end if;
  update public.objectives set health_override = 'OFF_TRACK' where id = v_o_past;
  select health, derived_health into v_h, v_d from public.objective_progress where objective_id = v_o_past;
  if v_h <> 'OFF_TRACK' or v_d <> 'ON_TRACK' then raise exception 'FAIL I5d: override should win over derived, got % and %', v_h, v_d; end if;
  -- a future cycle has nothing elapsed, so 0 progress is on track
  select elapsed_pct, derived_health into v_pct, v_d from public.objective_progress where objective_id = v_o;
  if v_pct <> 0 then raise exception 'FAIL I5e: a future cycle should be 0 elapsed, got %', v_pct; end if;

  -- a client role cannot write or read
  set local role authenticated;
  begin
    insert into public.key_results (company_id, objective_id, title, type, start_value, target_value) values (v_co, v_o, 'client write', 'NUMERIC', 0, 1);
    reset role;
    raise exception 'FAIL I6a: authenticated inserted a key result';
  exception when insufficient_privilege then reset role; end;
  reset role;
  set local role authenticated;
  begin
    perform 1 from public.objective_progress limit 1;
    reset role;
    raise exception 'FAIL I6b: authenticated read the progress view';
  exception when insufficient_privilege then reset role; end;
  reset role;
end;
v_ok := v_ok + 1;
