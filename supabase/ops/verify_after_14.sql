-- READ-ONLY checks after migration 14. Changes nothing. Every row should say OK.
select 'key_results, okr_checkins and both views exist; tables empty' as check_name,
       case when (select count(*) from information_schema.tables where table_schema='public' and table_name in ('key_results','okr_checkins')) = 2
             and (select count(*) from information_schema.views where table_schema='public' and table_name in ('key_result_progress','objective_progress')) = 2
             and (select count(*) from public.key_results) = 0 and (select count(*) from public.okr_checkins) = 0
            then 'OK' else 'CHECK' end as status
union all
select 'RLS on both tables',
       case when (select count(*) from pg_class where oid in ('public.key_results'::regclass,'public.okr_checkins'::regclass) and relrowsecurity) = 2
            then 'OK' else 'CHECK' end
union all
select 'clients hold no privileges on tables or views',
       case when not (has_table_privilege('authenticated','public.key_results','select,insert,update,delete')
                   or has_table_privilege('authenticated','public.okr_checkins','select,insert,update,delete')
                   or has_table_privilege('anon','public.key_results','select,insert,update,delete')
                   or has_table_privilege('anon','public.okr_checkins','select,insert,update,delete')
                   or has_table_privilege('authenticated','public.key_result_progress','select')
                   or has_table_privilege('authenticated','public.objective_progress','select')
                   or has_table_privilege('anon','public.key_result_progress','select')
                   or has_table_privilege('anon','public.objective_progress','select'))
            then 'OK' else 'CHECK' end
union all
select 'seven integrity and guard triggers present',
       case when (select count(*) from pg_trigger where not tgisinternal
                  and tgrelid in ('public.key_results'::regclass,'public.okr_checkins'::regclass)
                  and tgname in ('trg_server_only','trg_set_updated_at','trg_validate_key_result','trg_validate_checkin','trg_apply_checkin','trg_checkin_append_only')) = 7
            then 'OK' else 'CHECK' end
union all
select 'objectives and cycles still empty, existing data unchanged (companies 4, profiles 8, tasks 18)',
       case when (select count(*) from public.okr_cycles) = 0 and (select count(*) from public.objectives) = 0
             and (select count(*) from public.companies) = 4 and (select count(*) from public.profiles) = 8
             and (select count(*) from public.tasks) = 18 then 'OK' else 'CHECK' end;
