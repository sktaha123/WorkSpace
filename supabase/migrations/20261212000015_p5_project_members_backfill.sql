-- ============================================================
-- Phase 5 / 15: put existing task assignees on their projects (OPTIONAL)
-- STATUS: NOT APPLIED. Review before running; take a backup first.
--
-- Until now the app never recorded project members except the creator, so people with tasks in a
-- project are missing from its member list. From stage 5-1 the server adds them when a task is
-- assigned; this adds the ones assigned before that.
--
-- Effect: inserts rows into public.project_members. Changes and deletes nothing. Safe to run twice.
-- The app works without it: employees already see projects where they hold an open task.
--
-- Rollback: the rows added here share one joined_at (the transaction time). Note it after running:
--   select joined_at, count(*) from public.project_members group by joined_at order by joined_at desc;
-- then  delete from public.project_members where joined_at = '<that value>';
-- ============================================================
begin;

insert into public.project_members (project_id, user_id, role)
select distinct t.project_id, t.assigned_to, 'MEMBER'
from public.tasks t
join public.company_members cm
  on cm.company_id = t.company_id and cm.user_id = t.assigned_to and cm.status = 'ACTIVE'
where t.project_id is not null and t.assigned_to is not null
on conflict (project_id, user_id) do nothing;

commit;
