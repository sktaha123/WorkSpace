-- READ-ONLY checks after migration 07. Changes nothing. Every row should say OK.
select 'tables exist' as check_name,
       case when (select count(*) from pg_class where relnamespace = 'public'::regnamespace
                  and relname in ('task_comments', 'task_files') and relkind = 'r') = 2 then 'OK' else 'CHECK' end as status
union all
select 'RLS enabled on both',
       case when (select count(*) from pg_class where oid in ('public.task_comments'::regclass, 'public.task_files'::regclass)
                  and relrowsecurity) = 2 then 'OK' else 'CHECK' end
union all
select 'no client privileges on any public table',
       case when (select count(*) from information_schema.role_table_grants
                  where table_schema = 'public' and grantee in ('anon', 'authenticated')) = 0 then 'OK' else 'CHECK' end
union all
select 'service_role can use both tables',
       case when has_table_privilege('service_role', 'public.task_comments', 'insert')
             and has_table_privilege('service_role', 'public.task_files', 'insert') then 'OK' else 'CHECK' end
union all
select 'two SELECT-only p1_ policies',
       case when (select count(*) from pg_policies where schemaname = 'public' and policyname like 'p1\_%' and cmd = 'SELECT') = 2
             and (select count(*) from pg_policies where schemaname = 'public' and policyname like 'p1\_%') = 2 then 'OK' else 'CHECK' end
union all
select 'server-only guard triggers',
       case when (select count(*) from pg_trigger where tgname = 'trg_server_only' and not tgisinternal
                  and tgrelid in ('public.task_comments'::regclass, 'public.task_files'::regclass)) = 2 then 'OK' else 'CHECK' end
union all
select 'foreign keys (2 cascade to tasks, 2 set null to profiles)',
       case when (select count(*) from pg_constraint where contype = 'f'
                  and conrelid in ('public.task_comments'::regclass, 'public.task_files'::regclass)) = 4 then 'OK' else 'CHECK' end
union all
select 'both tables start empty',
       case when (select count(*) from public.task_comments) = 0 and (select count(*) from public.task_files) = 0 then 'OK' else 'CHECK' end
union all
select 'no table in public without RLS',
       case when (select count(*) from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r' and not relrowsecurity) = 0
            then 'OK' else 'CHECK' end;
