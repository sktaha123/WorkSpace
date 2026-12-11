-- Assertions for migration 11 (plpgsql statements; wrapped by build_rehearsals.js).
-- Everything runs inside a DO block that always raises at the end, so test updates are rolled back.

-- F1 every project matches the single formula, and status follows it
select count(*) into v_n from public.projects p
where p.progress is distinct from coalesce((select round(count(*) filter (where t.status = 'COMPLETED')::numeric * 100 / nullif(count(*), 0))
                                            from public.tasks t where t.project_id = p.id), 0)
   or p.status is distinct from (case when exists (select 1 from public.tasks t where t.project_id = p.id)
                                       and not exists (select 1 from public.tasks t where t.project_id = p.id and t.status <> 'COMPLETED')
                                      then 'COMPLETED' else 'IN_PROGRESS' end);
if v_n <> 0 then raise exception 'FAIL F1: % project(s) do not match the formula', v_n; end if;
v_ok := v_ok + 1;

-- F2 completing every task completes the project; reopening one task reopens it
declare
  v_pid uuid; v_tid uuid; v_prog int; v_stat text; v_cnt int;
begin
  select project_id, count(*) into v_pid, v_cnt from public.tasks where project_id is not null group by project_id order by count(*) desc limit 1;
  if v_pid is not null then
    update public.tasks set status = 'COMPLETED' where project_id = v_pid;
    select progress, status into v_prog, v_stat from public.projects where id = v_pid;
    if v_prog <> 100 or v_stat <> 'COMPLETED' then
      raise exception 'FAIL F2a: all tasks done but progress % status %', v_prog, v_stat;
    end if;
    select id into v_tid from public.tasks where project_id = v_pid limit 1;
    update public.tasks set status = 'TODO' where id = v_tid;
    select progress, status into v_prog, v_stat from public.projects where id = v_pid;
    if v_stat <> 'IN_PROGRESS' or v_prog <> round(((v_cnt - 1)::numeric / v_cnt) * 100) then
      raise exception 'FAIL F2b: one task reopened but progress % status %', v_prog, v_stat;
    end if;
  end if;
end;
v_ok := v_ok + 1;

-- F3 moving a task to another project of the same company recomputes both projects
declare
  v_tid uuid; v_from uuid; v_to uuid; v_co uuid; v_pf int; v_pt int; v_ef int; v_et int;
begin
  select t.id, t.project_id, t.company_id into v_tid, v_from, v_co
    from public.tasks t
   where t.project_id is not null
     and exists (select 1 from public.projects p2 where p2.company_id = t.company_id and p2.id <> t.project_id)
   limit 1;
  if v_tid is not null then
    select id into v_to from public.projects where company_id = v_co and id <> v_from limit 1;
    update public.tasks set project_id = v_to where id = v_tid;
    select progress into v_pf from public.projects where id = v_from;
    select progress into v_pt from public.projects where id = v_to;
    select coalesce(round(count(*) filter (where status = 'COMPLETED')::numeric * 100 / nullif(count(*), 0)), 0) into v_ef from public.tasks where project_id = v_from;
    select coalesce(round(count(*) filter (where status = 'COMPLETED')::numeric * 100 / nullif(count(*), 0)), 0) into v_et from public.tasks where project_id = v_to;
    if v_pf <> v_ef or v_pt <> v_et then
      raise exception 'FAIL F3: after move, from % (expected %), to % (expected %)', v_pf, v_ef, v_pt, v_et;
    end if;
  end if;
end;
v_ok := v_ok + 1;

-- F4 deleting the only/last tasks of a project resets it to 0 and IN_PROGRESS
declare
  v_pid uuid; v_prog int; v_stat text;
begin
  select project_id into v_pid from public.tasks where project_id is not null group by project_id order by count(*) limit 1;
  if v_pid is not null then
    delete from public.tasks where project_id = v_pid;
    select progress, status into v_prog, v_stat from public.projects where id = v_pid;
    if v_prog <> 0 or v_stat <> 'IN_PROGRESS' then
      raise exception 'FAIL F4: empty project has progress % status %', v_prog, v_stat;
    end if;
  end if;
end;
v_ok := v_ok + 1;

-- F5 the function keeps its hardening: security definer, empty search_path, not callable by clients
select count(*) into v_n from pg_proc p join pg_namespace n on n.oid = p.pronamespace
 where n.nspname = 'public' and p.proname = 'update_project_progress' and p.prosecdef
   and p.proconfig @> array['search_path=""'];
if v_n <> 1 then raise exception 'FAIL F5a: function hardening lost'; end if;
if has_function_privilege('anon', 'public.update_project_progress()', 'execute')
   or has_function_privilege('authenticated', 'public.update_project_progress()', 'execute') then
  raise exception 'FAIL F5b: clients can execute update_project_progress()';
end if;
v_ok := v_ok + 1;
