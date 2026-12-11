-- READ-ONLY checks after migration 10. Changes nothing. Every row should say OK.
select 'trg_set_updated_at on all 7 tables' as check_name,
       case when (select count(*) from pg_trigger where tgname = 'trg_set_updated_at' and not tgisinternal) = 7
            then 'OK' else 'CHECK' end as status
union all
select 'every public table with updated_at has the trigger',
       case when (select count(*) from information_schema.columns c
                  where c.table_schema = 'public' and c.column_name = 'updated_at'
                    and not exists (select 1 from pg_trigger t where t.tgrelid = ('public.' || c.table_name)::regclass
                                    and t.tgname = 'trg_set_updated_at' and not t.tgisinternal)) = 0
            then 'OK' else 'CHECK' end
union all
select 'clients cannot execute private.set_updated_at()',
       case when not has_function_privilege('anon', 'private.set_updated_at()', 'execute')
             and not has_function_privilege('authenticated', 'private.set_updated_at()', 'execute')
            then 'OK' else 'CHECK' end
union all
select 'function has an empty search_path',
       case when exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
                         where n.nspname = 'private' and p.proname = 'set_updated_at'
                           and p.proconfig @> array['search_path=""'])
            then 'OK' else 'CHECK' end
union all
select 'row counts unchanged (tasks 18, projects 4, profiles 8)',
       case when (select count(*) from public.tasks) = 18 and (select count(*) from public.projects) = 4
             and (select count(*) from public.profiles) = 8 then 'OK' else 'CHECK' end;
