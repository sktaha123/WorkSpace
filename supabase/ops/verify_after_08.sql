-- READ-ONLY checks after migration 08. Changes nothing. Every row should say OK.
select '18 CHECK constraints present and validated' as check_name,
       case when (select count(*) from pg_constraint where contype = 'c' and convalidated and connamespace = 'public'::regnamespace
                  and conname in ('tasks_status_check', 'tasks_priority_check', 'subtasks_status_check',
                    'projects_priority_check', 'projects_status_check', 'company_members_role_check',
                    'company_members_status_check', 'invitations_role_check', 'invitations_status_check',
                    'leaves_status_check', 'leaves_leave_type_check', 'company_verifications_status_check',
                    'companies_status_check', 'companies_company_type_check', 'chats_type_check',
                    'chats_category_check', 'project_members_role_check', 'profile_connections_status_check')) = 18
            then 'OK' else 'CHECK' end as status
union all
select 'duplicate project_members key removed, one remains',
       case when (select count(*) from pg_constraint where contype = 'f' and conrelid = 'public.project_members'::regclass
                  and confrelid = 'public.profiles'::regclass) = 1 then 'OK' else 'CHECK' end
union all
select 'created_by may be NULL on tasks and projects',
       case when (select count(*) from information_schema.columns where table_schema = 'public' and is_nullable = 'YES'
                  and column_name = 'created_by' and table_name in ('tasks', 'projects')) = 2 then 'OK' else 'CHECK' end
union all
select 'three SET NULL delete rules',
       case when (select count(*) from pg_constraint where contype = 'f' and confdeltype = 'n'
                  and conname in ('tasks_created_by_fkey', 'projects_created_by_fkey', 'leaves_reviewed_by_fkey')) = 3
            then 'OK' else 'CHECK' end
union all
select 'composite keys in place, old single-column keys gone',
       case when (select count(*) from pg_constraint where contype = 'f' and confdeltype = 'c'
                  and conname in ('tasks_project_company_fkey', 'subtasks_task_company_fkey')) = 2
             and (select count(*) from pg_constraint where conname in ('tasks_project_id_fkey', 'subtasks_task_id_fkey')) = 0
            then 'OK' else 'CHECK' end
union all
select 'exactly one tasks->projects and one subtasks->tasks relationship',
       case when (select count(*) from pg_constraint where contype = 'f' and conrelid = 'public.tasks'::regclass and confrelid = 'public.projects'::regclass) = 1
             and (select count(*) from pg_constraint where contype = 'f' and conrelid = 'public.subtasks'::regclass and confrelid = 'public.tasks'::regclass) = 1
            then 'OK' else 'CHECK' end
union all
select 'no cross-company task or subtask rows',
       case when (select count(*) from public.tasks t join public.projects p on p.id = t.project_id where p.company_id <> t.company_id) = 0
             and (select count(*) from public.subtasks s join public.tasks t on t.id = s.task_id where s.company_id <> t.company_id) = 0
            then 'OK' else 'CHECK' end
union all
select 'no row counts changed (tasks 18, subtasks 5, projects 4)',
       case when (select count(*) from public.tasks) = 18 and (select count(*) from public.subtasks) = 5
             and (select count(*) from public.projects) = 4 then 'OK' else 'CHECK' end
union all
select 'no public table without RLS',
       case when (select count(*) from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r' and not relrowsecurity) = 0
            then 'OK' else 'CHECK' end;
