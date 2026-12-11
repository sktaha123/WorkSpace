-- READ-ONLY checks after migration 13. Changes nothing. Every row should say OK.
select 'okr_cycles and objectives exist, both empty' as check_name,
       case when (select count(*) from information_schema.tables where table_schema='public' and table_name in ('okr_cycles','objectives')) = 2
             and (select count(*) from public.okr_cycles) = 0 and (select count(*) from public.objectives) = 0
            then 'OK' else 'CHECK' end as status
union all
select 'RLS on both tables',
       case when (select count(*) from pg_class where oid in ('public.okr_cycles'::regclass,'public.objectives'::regclass) and relrowsecurity) = 2
            then 'OK' else 'CHECK' end
union all
select 'clients hold no privileges',
       case when not (has_table_privilege('authenticated','public.okr_cycles','select,insert,update,delete')
                   or has_table_privilege('authenticated','public.objectives','select,insert,update,delete')
                   or has_table_privilege('anon','public.okr_cycles','select,insert,update,delete')
                   or has_table_privilege('anon','public.objectives','select,insert,update,delete'))
            then 'OK' else 'CHECK' end
union all
select 'validation, guard and updated_at triggers present',
       case when (select count(*) from pg_trigger where not tgisinternal
                  and tgrelid in ('public.okr_cycles'::regclass,'public.objectives'::regclass)
                  and tgname in ('trg_server_only','trg_set_updated_at','trg_validate_objective')) = 5
            then 'OK' else 'CHECK' end
union all
select 'existing data unchanged (companies 4, profiles 8, tasks 18)',
       case when (select count(*) from public.companies) = 4 and (select count(*) from public.profiles) = 8
             and (select count(*) from public.tasks) = 18 then 'OK' else 'CHECK' end;
