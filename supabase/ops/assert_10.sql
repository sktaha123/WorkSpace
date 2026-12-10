-- Assertions for migration 10 (plpgsql statements; wrapped by build_rehearsals.js).
-- Runs inside a DO block that always raises at the end, so the test updates are rolled back.

-- E1 the function exists, is not executable by clients, and the 7 triggers exist
select count(*) into v_n from pg_trigger t
where not t.tgisinternal and t.tgname = 'trg_set_updated_at'
  and t.tgrelid in ('public.companies'::regclass, 'public.company_verifications'::regclass,
    'public.profile_connections'::regclass, 'public.profiles'::regclass,
    'public.projects'::regclass, 'public.subtasks'::regclass, 'public.tasks'::regclass);
if v_n <> 7 then raise exception 'FAIL E1a: expected 7 triggers, found %', v_n; end if;
if has_function_privilege('anon', 'private.set_updated_at()', 'execute')
   or has_function_privilege('authenticated', 'private.set_updated_at()', 'execute') then
  raise exception 'FAIL E1b: clients can execute private.set_updated_at()';
end if;
v_ok := v_ok + 1;

-- E2 every table that has an updated_at column is covered (none missed)
select count(*) into v_n from information_schema.columns c
where c.table_schema = 'public' and c.column_name = 'updated_at'
  and not exists (select 1 from pg_trigger t
                  where t.tgrelid = ('public.' || c.table_name)::regclass
                    and t.tgname = 'trg_set_updated_at' and not t.tgisinternal);
if v_n <> 0 then raise exception 'FAIL E2: % table(s) with updated_at have no trigger', v_n; end if;
v_ok := v_ok + 1;

-- E3 an update bumps updated_at, even when the caller sends an old value (tasks)
declare
  v_id uuid; v_before timestamptz; v_after timestamptz;
begin
  select id into v_id from public.tasks limit 1;
  if v_id is not null then
    update public.tasks set updated_at = '2000-01-01' where id = v_id;
    select updated_at into v_after from public.tasks where id = v_id;
    if v_after < now() - interval '1 minute' then
      raise exception 'FAIL E3: client-supplied old updated_at survived (%)', v_after;
    end if;
  end if;
end;
v_ok := v_ok + 1;

-- E4 the same holds on every covered table that has rows
declare
  r record; v_id uuid; v_v timestamptz;
begin
  for r in select unnest(array['companies','company_verifications','profile_connections','profiles','projects','subtasks','tasks']) as tbl loop
    execute format('select id from public.%I limit 1', r.tbl) into v_id;
    if v_id is not null then
      execute format('update public.%I set updated_at = %L where id = $1', r.tbl, '2000-01-01') using v_id;
      execute format('select updated_at from public.%I where id = $1', r.tbl) into v_v using v_id;
      if v_v < now() - interval '1 minute' then
        raise exception 'FAIL E4: % did not stamp updated_at (%)', r.tbl, v_v;
      end if;
    end if;
  end loop;
end;
v_ok := v_ok + 1;

-- E5 lesson from migration 08: every single-column CHECK must accept its column default
declare
  r record; v_expr text; v_res boolean;
begin
  for r in
    select k.conname, a.attname as col, pg_get_expr(d.adbin, d.adrelid) as def,
           pg_get_expr(k.conbin, k.conrelid) as chk
    from pg_constraint k
    join pg_attribute a on a.attrelid = k.conrelid and a.attnum = k.conkey[1]
    join pg_attrdef d on d.adrelid = k.conrelid and d.adnum = a.attnum
    where k.contype = 'c' and k.connamespace = 'public'::regnamespace and array_length(k.conkey, 1) = 1
  loop
    v_expr := regexp_replace(r.chk, '\m' || r.col || '\M', '(' || r.def || ')', 'g');
    execute 'select ' || v_expr into v_res;
    if v_res is not true then
      raise exception 'FAIL E5: default of % violates %', r.col, r.conname;
    end if;
  end loop;
end;
v_ok := v_ok + 1;
