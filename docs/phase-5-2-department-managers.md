# Stage 5-2: department managers and department tasks

What they may do now is chosen by the Owner: see docs/permissions.md.

Status (2026-12-13): 5-2a is built, with the recommended decisions 1 to 4. 5-2b is proposed and migration 16 is not applied. It expands stage 5-2 of
[phase-5-project-first-plan.md](phase-5-project-first-plan.md).

## The problem

Choosing a department's manager changes that person's **company** role from Employee to Manager
(`server/controllers/department.controller.js`, `createDepartment`). A company Manager can create
projects and tasks anywhere, review anyone's work and decide anyone's leave.

A department manager should be a position inside one department. The company role stays Employee.

## Two parts, two releases

| Part | What | Database change |
|---|---|---|
| **5-2a** | Stop the promotion. Give department managers powers over their own department only. | None |
| **5-2b** | Give a task to a whole department, with subtasks that the manager reviews. | Migration 16 |

5-2a closes the permission gap on its own, so it can ship first.

## 5-2a: powers limited to one department

"Their people" means active members whose department is one where they are named manager.

| Action | Department manager (company role: Employee) |
|---|---|
| Create a task | For their people, in a project they belong to |
| Review finished work | Tasks assigned to their people. Never their own |
| Delete a task | Tasks they created |
| Create a project, add or remove project members | No |
| Leave | Decide requests from their people. Never their own |
| Attendance | See their people's |
| Department goals | Yes (already works this way) |
| Invite people, change roles, create departments | No |

**Server**
- One helper in `server/utils/` answers "which departments and people does this caller manage".
- Task, review, leave and attendance routes that now require the Manager role also accept a
  department manager, and check the target person inside the controller.
- Lists (pending reviews, leave, attendance) are filtered to their people.
- `createDepartment` no longer changes the company role.
- Tests for every row above, including "a manager of another department is refused".

**Screens**
- A department manager sees the employee Home and menu, plus Reviews, and "New task" offering
  only their people.
- The role description on the Members page is updated.

**Existing people.** Anyone already promoted keeps the company Manager role. Nothing is changed
automatically, because the app cannot tell a promotion from a deliberate choice. Set them back to
Employee on the Members page.

## 5-2b: department tasks

1. Owner or admin creates a task, picks a department and a mode.
2. The task is assigned to the department's manager, so it shows in their My work.
3. **Manager leads** (default): the manager adds subtasks and gives them to members. Each member
   submits their subtask; the manager approves it or sends it back. When all are approved, the
   manager submits the task.
4. **Team shares:** any member of the department ticks off subtasks; the manager submits the task.
5. The person who created the task approves it or sends it back.

**Rules**
- A department without a manager cannot be given a task.
- Nobody approves their own work, except an owner.
- A department task counts as one task in project progress.
- Giving a department task adds the department's members to the project.
- If the department's manager changes, its open department tasks move to the new manager.

## Migration 16

File: `supabase/migrations/20261213000016_p5_department_tasks.sql`. **Not applied.**

- `tasks`: adds `department_id` and `team_mode`. Both are empty for every existing task.
- `departments`: a unique key on `(id, company_id)`, so a task cannot point at another company's
  department.
- `subtasks`: allows a `REVIEW` status; adds `reviewed_by`, `reviewed_at` and `review_note`.

It adds columns and rules only. No row is changed or deleted. The current app keeps working after
it runs, because it never writes the new values. No row-level security policy changes: the server
does the department checks, and browsers cannot write these tables.

**Before running it:** take a backup ([backup-and-restore.md](backup-and-restore.md)), read the
file, then run it before deploying the 5-2b server code.

## Decisions for you

| # | Question | Recommendation | Trade-off |
|---|---|---|---|
| 1 | Should a department manager decide their people's leave? | Yes | If no, only owners, admins and company managers decide it. |
| 2 | Which projects can they add tasks to? | Ones they belong to | A manager or admin has to add them to a project first. |
| 3 | Can they create projects? | No | Departments depend on an owner, admin or company manager to start work. |
| 4 | Change already promoted people back automatically? | No | You have to do it by hand, once. |
