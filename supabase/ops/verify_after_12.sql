-- READ-ONLY checks after migration 12. Changes nothing. Every row should say OK.
select 'all 10 new indexes exist and are valid' as check_name,
       case when (select count(*) from pg_index i join pg_class c on c.oid = i.indexrelid
                  where c.relnamespace = 'public'::regnamespace and i.indisvalid
                    and c.relname in ('idx_leaves_company_id','idx_leaves_user_id','idx_invitations_company_id',
                      'idx_invitations_recipient_user_id','idx_departments_company_id','idx_notifications_company_id',
                      'idx_activity_logs_company_id','idx_activity_logs_user_id','idx_chats_initiator_recipient',
                      'idx_chats_recipient_user_id')) = 10
            then 'OK' else 'CHECK' end as status
union all
select 'the 10 targeted foreign keys are covered',
       case when (select count(*) from pg_constraint k
                  where k.contype = 'f' and k.connamespace = 'public'::regnamespace
                    and k.conname in ('leaves_company_id_fkey','leaves_user_id_fkey','invitations_company_id_fkey',
                      'invitations_recipient_user_id_fkey','departments_company_id_fkey','notifications_company_id_fkey',
                      'activity_logs_company_id_fkey','activity_logs_user_id_fkey','chats_initiator_user_id_fkey',
                      'chats_recipient_user_id_fkey')
                    and not exists (select 1 from pg_index i where i.indrelid = k.conrelid and i.indisvalid
                                    and (i.indkey::int2[])[0:cardinality(k.conkey)-1] = k.conkey)) = 0
            then 'OK' else 'CHECK' end
union all
select 'existing indexes still present (nothing dropped)',
       case when (select count(*) from pg_class c
                  where c.relnamespace = 'public'::regnamespace and c.relkind = 'i'
                    and c.relname in ('idx_tasks_project_id','idx_subtasks_task_id','idx_tasks_company_id',
                      'idx_notifications_user_id','chats_direct_pair_idx','idx_invitations_token','invitations_token_key')) = 7
            then 'OK' else 'CHECK' end
union all
select 'row counts unchanged (tasks 18, companies 4, profiles 8)',
       case when (select count(*) from public.tasks) = 18 and (select count(*) from public.companies) = 4
             and (select count(*) from public.profiles) = 8 then 'OK' else 'CHECK' end;
