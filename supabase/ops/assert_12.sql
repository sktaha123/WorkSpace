-- Assertions for migration 12 (plpgsql statements; wrapped by build_rehearsals.js).
-- Runs inside a DO block that always raises at the end, so everything is rolled back.

-- G1 all 10 indexes exist and are valid
select count(*) into v_n
from pg_index i join pg_class c on c.oid = i.indexrelid
where c.relnamespace = 'public'::regnamespace and i.indisvalid
  and c.relname in ('idx_leaves_company_id','idx_leaves_user_id','idx_invitations_company_id',
    'idx_invitations_recipient_user_id','idx_departments_company_id','idx_notifications_company_id',
    'idx_activity_logs_company_id','idx_activity_logs_user_id','idx_chats_initiator_recipient',
    'idx_chats_recipient_user_id');
if v_n <> 10 then raise exception 'FAIL G1: expected 10 valid new indexes, found %', v_n; end if;
v_ok := v_ok + 1;

-- G2 each of the 10 targeted foreign keys is now covered by an index whose leading columns match
select count(*) into v_n
from pg_constraint k
where k.contype = 'f' and k.connamespace = 'public'::regnamespace
  and k.conname in ('leaves_company_id_fkey','leaves_user_id_fkey','invitations_company_id_fkey',
    'invitations_recipient_user_id_fkey','departments_company_id_fkey','notifications_company_id_fkey',
    'activity_logs_company_id_fkey','activity_logs_user_id_fkey','chats_initiator_user_id_fkey',
    'chats_recipient_user_id_fkey')
  and not exists (select 1 from pg_index i where i.indrelid = k.conrelid and i.indisvalid
                  and (i.indkey::int2[])[0:cardinality(k.conkey)-1] = k.conkey);
if v_n <> 0 then raise exception 'FAIL G2: % targeted foreign key(s) still have no covering index', v_n; end if;
v_ok := v_ok + 1;

-- G3 nothing was dropped: the indexes the composite foreign keys rely on are still there,
-- and so are the other existing indexes on the touched tables
select count(*) into v_n from pg_class c
where c.relnamespace = 'public'::regnamespace and c.relkind = 'i'
  and c.relname in ('idx_tasks_project_id','idx_subtasks_task_id','idx_tasks_company_id',
    'idx_notifications_user_id','chats_direct_pair_idx','idx_invitations_token','invitations_token_key');
if v_n <> 7 then raise exception 'FAIL G3: an existing index is missing (found % of 7)', v_n; end if;
v_ok := v_ok + 1;

-- G4 the planner can actually use the new indexes (forced with enable_seqscan off, because tiny tables prefer a seq scan)
declare
  r record; v_plan text; v_q text; v_idx text;
begin
  perform set_config('enable_seqscan', 'off', true);
  for v_q, v_idx in
    select * from (values
      ($q$select 1 from public.leaves where company_id = '00000000-0000-0000-0000-000000000000'::uuid$q$, 'idx_leaves_company_id'),
      ($q$select 1 from public.invitations where recipient_user_id = '00000000-0000-0000-0000-000000000000'::uuid$q$, 'idx_invitations_recipient_user_id'),
      ($q$select 1 from public.chats where initiator_user_id = '00000000-0000-0000-0000-000000000000'::uuid$q$, 'idx_chats_initiator_recipient'),
      ($q$select 1 from public.chats where recipient_user_id = '00000000-0000-0000-0000-000000000000'::uuid$q$, 'idx_chats_recipient_user_id')
    ) t(q, i)
  loop
    v_plan := '';
    for r in execute 'explain ' || v_q loop v_plan := v_plan || (r."QUERY PLAN") || E'\n'; end loop;
    if position(v_idx in v_plan) = 0 then
      raise exception 'FAIL G4: planner did not use % for: %  plan: %', v_idx, v_q, v_plan;
    end if;
  end loop;
  perform set_config('enable_seqscan', 'on', true);
end;
v_ok := v_ok + 1;

-- G5 no rows were touched
if (select count(*) from public.tasks) <> 18 or (select count(*) from public.companies) <> 4
   or (select count(*) from public.profiles) <> 8 then
  raise exception 'FAIL G5: baseline row counts changed';
end if;
v_ok := v_ok + 1;
