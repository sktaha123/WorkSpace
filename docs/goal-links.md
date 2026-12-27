# Goal links: the work behind a goal

A project or a task can name the goal it helps. The link is optional. It moves only a goal that is measured by its work ("When its work is done", see `docs/goals.md`); any other goal has a number of its own, and the linked work is shown beside it.

## Rules

- A goal set on a **project** covers all its tasks. A goal set on a **task** replaces the project's goal for that task.
- Only goals that are not archived, and still running, can be chosen. An existing link stays when its goal is archived or over.
- A task cannot opt out of its project's goal. It can only help a different one.
- Linking a project follows the rule for editing a project: Owner, Admin, Manager. Linking a task follows the rule for editing its text: whoever may do that may set its goal.
- Everyone who opens a goal sees the counts for all its work. Employees see only the names of tasks and projects they can open elsewhere, and a department manager also sees their people's tasks.
- "Late" means not done and past its deadline, by the India calendar day (`server/utils/clock.js`, shared with the deadline reminders).
- Deleting a goal keeps its projects and tasks and removes the link.

## How it works

- **Database:** `projects.objective_id` and `tasks.objective_id`, both nullable (migration `20261225000019`). The foreign keys include `company_id`, so a link cannot reach another company. This replaces the `okr_links` table once sketched in `docs/phase-3-plan.md`: one goal per task needs no table of its own.
- **Server:** `server/utils/goals.js`. Create and edit requests for projects and tasks accept `objectiveId` (null or empty clears it). `GET /okrs/objectives/:id` returns `work`, `GET /tasks` and `GET /projects/:id` return `goal`.
- **App:** `components/okr/GoalSelect.jsx` (the choice) and `components/okr/GoalWork.jsx` (the section on the goal page).

**Order of release:** apply the migration before the server that uses it. The older server ignores the new columns.
