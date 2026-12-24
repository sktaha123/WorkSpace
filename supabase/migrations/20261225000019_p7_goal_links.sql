-- ============================================================
-- Phase 7 / 19: link projects and tasks to goals
-- STATUS: APPLIED to the live database on 2026-12-24
--
-- Adds one optional column to two tables. Existing rows keep null, which means no goal.
--   projects.objective_id   the goal every task in the project helps
--   tasks.objective_id      a different goal for this task only
--   objectives              + a unique key on (id, company_id), so a link can never point at another company's goal
--
-- Display only: finished tasks never change a goal's progress (docs/phase-3-plan.md, D9).
-- Deleting a goal clears the link and keeps the project or task.
--
-- Apply before deploying the server that reads these columns.
--
-- Rollback:
--   alter table public.tasks drop column objective_id;
--   alter table public.projects drop column objective_id;
--   alter table public.objectives drop constraint objectives_id_company_key;
-- ============================================================
begin;

alter table public.objectives add constraint objectives_id_company_key unique (id, company_id);

alter table public.projects
  add column objective_id uuid,
  add constraint projects_objective_company_fkey foreign key (objective_id, company_id)
    references public.objectives (id, company_id) on delete set null (objective_id);

alter table public.tasks
  add column objective_id uuid,
  add constraint tasks_objective_company_fkey foreign key (objective_id, company_id)
    references public.objectives (id, company_id) on delete set null (objective_id);

create index idx_projects_objective_id on public.projects (objective_id) where objective_id is not null;
create index idx_tasks_objective_id on public.tasks (objective_id) where objective_id is not null;

commit;
