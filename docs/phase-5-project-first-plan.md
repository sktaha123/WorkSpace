# Phase 5: project-first WorkSphere

Status: proposed on 2026-12-12. Stage 5-1 is built and not yet released. Later stages wait for approval.

## Aim

WorkSphere should be understood in one sentence:

> Create a project, add your people, give them tasks, and see how far along it is.

Projects become the centre of the product. Goals stay, as an optional feature a company switches on.

## What the code does today

Checked against the code on 2026-12-12.

| Area | Today |
|---|---|
| Project members | The `project_members` table exists. The server accepts `memberIds` when a project is created, but the form never sends it, so a project's only member is its creator. |
| Members on screen | Neither project endpoint returns members. The project page shows none. |
| Managing a project | Create and read only. No edit, archive or delete. No adding or removing people afterwards. |
| Tasks | Belong to one project and one assignee. The assignee does not have to be a project member. |
| Departments | A person has at most one department (`company_members.department_id`). Projects have no link to departments. |
| Progress | Completed tasks divided by all tasks, calculated by a database trigger. |
| Visibility | Every active member, employees included, can open every project and see all its task titles. |
| Overdue | Home, My work and the project page read `deadline`; Reports reads `due_date`, then `deadline`. |
| Goals | Second item in the menu, on Home, in setup steps, in the phone bar and in the command palette. Not connected to projects. |

The first three rows are the main problem: the project side is not finished enough to be the centre.

## Stages

One branch and one pull request per stage, in this order.

### 5-1. People on a project

- Server: return members with each project; add and remove members (owner, admin, manager).
- Assigning a task to someone outside the project adds them to it.
- A member with tasks in the project cannot be removed until those tasks are reassigned.
- Screens: members panel on the project page; member picker on create, with "add a whole department".
- Optional migration 15: add existing task assignees to their projects. It inserts rows only, with `on conflict do nothing`. You review it before it runs.

Done when a manager can create a project with people, change them later, and tests cover the permission and company-boundary rules.

### 5-2. Departments and team tasks

A department manager is a position inside one department, not a company-wide role. Today, choosing one promotes that person to company Manager; that promotion stops. People who already hold the company Manager role keep it.

**Setup**

1. Owner or admin creates a department, for example Design.
2. Adds members to it.
3. Picks one of them as department manager. Their powers apply to that department only.

**Task for one person**

1. Owner, admin or the department manager creates the task and picks a person.
2. Optional: allow them to add subtasks.
3. The person does the work and submits it.
4. The person who created the task approves it, or sends it back with a reason.

**Task for a whole department: manager leads (default)**

1. Owner or admin creates the task and picks the department.
2. The department manager is notified and becomes responsible for it.
3. The manager adds subtasks and assigns them to members.
4. Each member does their subtask and submits it.
5. The manager approves it or sends it back.
6. When every subtask is approved, the manager submits the whole task.
7. The person who created it gives final approval.

**Task for a whole department: team shares**

1. Owner or admin creates the task, picks the department and chooses "team shares".
2. Any member can tick off subtasks.
3. The manager submits the task when the work is done.
4. The person who created it approves it or sends it back.

**Rules**

- Nobody approves their own work, except an owner.
- Only the department manager, an owner or an admin can check another person's subtask.
- A department without a manager cannot be given a task.
- A department task counts as one task in project progress.
- Assigning a department to a project task adds that department's members to the project.
- One department per person and one manager per department.

**Build**

- Migration 16: add `tasks.department_id` and the team mode, and a "in review" state with a reviewer for subtasks (today a subtask can only be open or done).
- Server: permission checks scoped to the department, with tests for each rule above.
- Screens: department page with members and manager; "one person or a department" on the task form.

### 5-3. Edit and archive a project

- Edit name, description, priority, deadline and budget. Status stays calculated from tasks.
- Archive and restore. Archived projects leave the lists, and their tasks leave Home and My work.
- Migration 17: add `projects.archived_at`.
- No delete button. Deleting a project row also deletes all its tasks.

### 5-4. Project page and progress

- One page per project: progress, deadline, open and overdue tasks, people, departments, tasks.
- A row per person: done, open, overdue. A row per department, from the same numbers.
- "Add task" on the page, with the project already chosen.
- One overdue rule used by every screen: not completed, and the due date is before today.
- Projects list shows progress, deadline, overdue count and people.

### 5-5. Put projects first

- Menu: Home, Projects, My work, Reviews, then team pages.
- Home: "Do next" stays. "Where the goals stand" is replaced by project progress.
- Setup steps: name the company, invite people, create a project, add a task.
- Phone bar, command palette, tour and landing page follow the same order and wording.

### 5-6. Goals become optional

- Migration 18: `companies.goals_enabled`, default off, set on for companies that already have goals.
- Switch in company settings (owner and admin).
- When off: no Goals in menus, Home, Reports, palette or setup, and goal addresses lead to Home.
- No goal data or endpoints are removed.
- Update the overview in `CLAUDE.md`, which currently describes WorkSphere as OKR software.

## Decisions for you

| # | Question | Recommendation | Trade-off |
|---|---|---|---|
| 1 | Should employees see only projects they belong to? | Yes | Less company-wide visibility. Needs server checks, built in 5-1. |
| 2 | How does a project get departments? | From its members' departments | No new table and nothing to keep in step. A department cannot be attached before someone from it joins. |
| 3 | Goals off by default? | Yes, on for companies already using them | New customers will not discover goals without looking in settings. |
| 4 | Who manages project members? | Owner, admin, manager | A project lead who is an employee cannot. |

If you want departments attached to a project directly, 5-4 needs a `project_departments` table and one more migration.

## Database and release notes

- Migrations are written as files in `supabase/migrations/` and applied only after you review them.
- Take a backup before applying each one.
- Apply a stage's migration before deploying its server code.
- Server stages need the backend redeployed, not only the website.

## Not in this phase

Billing, time tracking, payroll, task dependencies, Gantt charts, and links between goals and projects.
