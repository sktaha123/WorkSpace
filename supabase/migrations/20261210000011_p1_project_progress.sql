-- ============================================================
-- Phase 1 / 11: one project-progress formula, owned by the database (decision D1)
-- STATUS: APPLIED to the live project 2026-12-11 (recorded in Supabase history as p1_project_progress).
-- Result: progress values unchanged; "Adidas track" (1 of 1 done) is now COMPLETED; the other 3 IN_PROGRESS.
--
-- Today two formulas fight each other:
--   * the database trigger update_project_progress():  completed tasks / total tasks
--   * server/controllers/task.controller.js recalculateProjectProgress(): average of
--     per-task progress, where a task with subtasks counts as its subtask share
-- The JS version runs after the trigger and overwrites its result, so the number a
-- user sees depends on which code path ran last. Approved decision D1: use
-- completed tasks / total tasks, computed only by the database.
--
-- This migration:
--   1. Replaces update_project_progress() so that it
--        - recomputes BOTH projects when a task moves from one project to another
--          (the old version only recomputed the new one, leaving the old stale),
--        - sets projects.status: COMPLETED when the project has tasks and all of them
--          are COMPLETED, otherwise IN_PROGRESS (the approved list is IN_PROGRESS and
--          COMPLETED only),
--        - no longer sets updated_at (migration 10's trigger does that).
--      Same SECURITY DEFINER, empty search_path, same trigger. Grants unchanged.
--   2. Recomputes progress and status for every existing project once.
--
-- Visible effect on current data (4 test projects): progress values already equal
-- completed/total, so they do not change. "Adidas track" (1 of 1 done) becomes
-- COMPLETED. The other three stay IN_PROGRESS.
--
-- Rollback: re-create the previous function (create or replace public.update_project_progress()
-- security definer, search_path '', which recomputed only coalesce(new.project_id, old.project_id)
-- as round(completed/total*100), 0 when no tasks, and set updated_at = now()), then
--   update public.projects set status = 'IN_PROGRESS';
-- (live values before this migration were all IN_PROGRESS). Progress values are derived
-- data and are recomputed on the next task change.
-- ============================================================
begin;

create or replace function public.update_project_progress()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ids       uuid[] := '{}';
  v_id        uuid;
  v_total     int;
  v_completed int;
begin
  if tg_op = 'UPDATE' and old.status is not distinct from new.status
     and old.project_id is not distinct from new.project_id then
    return new;
  end if;

  if tg_op in ('INSERT', 'UPDATE') and new.project_id is not null then
    v_ids := array_append(v_ids, new.project_id);
  end if;
  if tg_op in ('UPDATE', 'DELETE') and old.project_id is not null
     and not (old.project_id = any (v_ids)) then
    v_ids := array_append(v_ids, old.project_id);
  end if;

  foreach v_id in array v_ids loop
    select count(*), count(*) filter (where status = 'COMPLETED')
      into v_total, v_completed
      from public.tasks where project_id = v_id;

    update public.projects
       set progress = case when v_total > 0 then round((v_completed::numeric / v_total) * 100) else 0 end,
           status   = case when v_total > 0 and v_completed = v_total then 'COMPLETED' else 'IN_PROGRESS' end
     where id = v_id;
  end loop;

  return coalesce(new, old);
end
$$;

-- One-time recompute of existing projects with the same rule.
update public.projects p
   set progress = coalesce((select case when count(*) > 0
                                        then round((count(*) filter (where t.status = 'COMPLETED'))::numeric / count(*) * 100)
                                        else 0 end
                            from public.tasks t where t.project_id = p.id), 0),
       status   = case when exists (select 1 from public.tasks t where t.project_id = p.id)
                        and not exists (select 1 from public.tasks t where t.project_id = p.id and t.status <> 'COMPLETED')
                       then 'COMPLETED' else 'IN_PROGRESS' end;

commit;
