# Phase 1: schema integrity and migrations

Status: COMPLETE (2026-12-11). All stages were approved and executed; see "Outcome" below. Date: 2026-12-10 (plan), 2026-12-11 (completed).
Facts below were read from the live project (read-only) and the server code on `main`.

## 1. What is wrong today (verified)

| # | Finding | Evidence |
|---|---|---|
| F1 | **Two tables the code uses do not exist**: `task_comments`, `task_files`. Adding a task comment always fails, the timeline's comment list silently comes back empty, task file upload is disabled (501). | `task.controller.js` queries both; neither is in `pg_class` |
| F2 | **Two competing progress formulas** write `projects.progress`. The DB trigger `trg_project_progress` uses completed tasks / total tasks. The JS function `recalculateProjectProgress` averages per-task progress (tasks with subtasks count by subtask completion). Whichever ran last wins, so the number depends on which code path touched the task. | `update_project_progress()` definition; `task.controller.js:70` |
| F3 | **Almost no CHECK constraints**: 3 across 19 tables (`profiles.system_role`, `tasks.effort_points`, `tasks.verification_status`). Statuses, roles, priorities and chat types are free text. | `pg_constraint` |
| F4 | **Inconsistent priority values**: `tasks.priority` is lowercase (`high`), `projects.priority` is uppercase (`MEDIUM`). | live data |
| F5 | **Foreign keys without a delete rule** (default NO ACTION): `tasks.created_by`, `projects.created_by`, `leaves.reviewed_by`. Deleting an auth user who created a task or project is refused. | `pg_constraint` |
| F6 | **Duplicate foreign keys**: `project_members.user_id` has two FKs to `profiles`; `company_members.user_id` has one to `auth.users` and one to `profiles`. | `pg_constraint` |
| F7 | **Cross-company links are not enforced**: nothing stops a task pointing at a project of another company, or a subtask at another company's task. Today there are 0 violations, so this is a guard, not a repair. | integrity probes, all 0 |
| F8 | **No `updated_at` triggers at all.** 7 tables have the column; the code sets it by hand, so any code path that forgets leaves stale timestamps. | `pg_trigger` |
| F9 | **No baseline.** `supabase/migrations/` starts at the Phase 0 files. The original schema exists only as a backup export (`schema_before_phase0.sql`), so a fresh environment cannot be built from the repo. | repo |
| F10 | **Three small bugs carried over from Phase 0**: the Reject button sends no reason but the server requires one; completing all subtasks bypasses the proof-of-work requirement; `getCompanyDetails` returns `invite_code` to every member. | known since Phase 0 |

One more data point that limits what constraints are safe: 1 task is in `REVIEW` with
`verification_status = 'NONE'`, so a rule tying those two together would fail today. I will not add one.

Current data (all test data): 8 users, 4 companies, 4 projects, 18 tasks, 3 subtasks, 8 messages.
Every status value found in the data fits the lists in section 3, so no row needs rewriting.

## 2. Decisions needed from you

| # | Decision | Options | My recommendation |
|---|---|---|---|
| D1 | **One progress formula** (this is a business rule; I will not pick it silently) | **A** completed tasks / total tasks. **B** average of per-task progress, subtasks counted when present (the JS version). **C** weight tasks by `effort_points` (1 to 5). | **A now, computed only in the database**, and kept deliberately simple, because Phase 3 (OKR) replaces project progress with key-result progress anyway. B and C are easy to add later in the same function. Under A, subtask completion does not move the project bar. If that matters to you today, choose B. |
| D2 | Allowed values for each status/role/type column | I will derive them from the code and show you the full list before writing the migration. | Approve the list when I show it. |
| D3 | Delete rule for `created_by` / `reviewed_by` | SET NULL (keep the record, lose the author) or keep blocking deletion. | **SET NULL**: users must be deletable (GDPR-style requests), and history should survive. Needs the columns to be nullable; I will check first. |
| D4 | Cross-company integrity (F7) | **Composite foreign keys** (needs a UNIQUE on `(id, company_id)` in `projects` and `tasks`), a **trigger**, or **skip** (the API already checks it). | **Composite FKs**: declarative, no trigger code to maintain. Skip is acceptable if you want a smaller phase. |
| D5 | Baseline (F9) | Generate one `baseline` SQL from the live catalog and commit it, marked as a snapshot (not run on production). | Do it, but **I cannot prove a fresh build works** without a throwaway database. I will say so in the file, and test it on a local Postgres if you have Docker. |
| D6 | Order | Small bug fixes (F10) first, or schema first. | **Bug fixes first**, in one small code PR. The `invite_code` exposure is a security issue and should not wait for schema work. |

## 3. Proposed stages

Same rules as Phase 0: one branch per stage, migrations are files that you run, I verify afterwards
with read-only queries, nothing destructive without its own approval. Before the first schema change I
refresh the backups (data and schema export, outside OneDrive).

| Stage | Content | Risk | Rollback |
|---|---|---|---|
| **P1-0** | Code-only PR for F10: send the reject reason from the UI; require proof when the last subtask completes a task that needs it; stop returning `invite_code` to non-managers. Extend the live test. | Low | revert PR |
| **P1-1 (migration 07)** | Create `task_comments` and `task_files` with FKs (CASCADE from the task), `company_id`, indexes, RLS enabled, no client grants, a `trg_server_only` write guard, and a read policy through `private.can_access_task`. Purely additive. Then a code PR turns task file upload back on (private bucket, reusing the Phase 0 helper) and removes the silent failure in the timeline. | Low (new empty tables) | drop the two tables |
| **P1-2 (migration 08)** | CHECK constraints for the enumerations in D2 (all `NOT VALID` first, then `VALIDATE` in the same migration, so a bad row aborts with a clear message). Remove the duplicate FKs (F6). Apply D3 and D4 if approved. Does not touch priority casing: the code writes lowercase for tasks and uppercase for projects, so each is constrained as it is. Normalizing them is a separate decision (it touches the client). | Medium (a constraint can reject writes the code still makes) | `ALTER TABLE ... DROP CONSTRAINT` list kept in the file header |
| **P1-3 (migration 09)** | One `private.set_updated_at()` trigger function and a `BEFORE UPDATE` trigger on the 7 tables that already have `updated_at`. The manual updates in the code keep working. | Low | drop the triggers |
| **P1-4 (migration 10)** | Replace `update_project_progress()` with the formula from D1, add a trigger on `subtasks` if D1 = B, and recompute stored progress for the 4 existing projects. Then a code PR deletes `recalculateProjectProgress` and its calls so the DB is the only writer. | Medium (the visible progress numbers can change) | the current function definition is copied into the migration header, so the old version can be restored by running it |
| **P1-5** | Baseline snapshot (D5), docs update (Phase 0 and Phase 1 marked complete). | Low | n/a |

Each of 08, 09 and 10 gets a rollback-only rehearsal (one `DO` block that always raises an exception),
as in Phase 0, before you run the real file.

## 4. Tests

- Extend `server/scripts/phase0-live-test.js` (self-cleaning) with: comment create/list, file upload and signed
  URL, rejected invalid status values (400 from the API and a CHECK failure when forced through SQL as the service role),
  project progress after status and subtask changes, `invite_code` hidden from non-managers, reject-with-reason flow.
- Unit tests for the new validation helpers.
- Read-only verify SQL after each migration (constraint present and validated, trigger present, row counts unchanged).

## 5. Risks and limits

- A new CHECK can only be proven against the **current** data and the code I read. Any value the client sends that I
  did not find in the code would start failing. The `NOT VALID` then `VALIDATE` step catches existing rows, not future writes, so D2
  must be reviewed carefully.
- The progress formula is a product decision; changing it changes numbers users already see.
- There is no staging database. Rehearsals run inside rolled-back transactions on the live project, which is safe for DDL
  but not a substitute for a real second environment. I recommend a separate Supabase project for staging before real customer data arrives (Phase 2). I have not checked the plan limits or cost of a second project.
- Not verified yet: the full list of status and type values used by the client; whether `created_by` columns are nullable.

## 6. What I need from you

Answers to D1 to D6 (or "go with your recommendations"). After that I start P1-0 and show you the diff before anything else.

## 7. Outcome (2026-12-11)

The stage table above was written before the work and its migration numbers drifted: P1-2 became
migrations 08 and 09, P1-3 became 10, P1-4 became 11. What actually shipped:

| Stage | PR | Migration (applied live) | Result |
|---|---|---|---|
| P1-0 bug fixes | #4 | none | reject reason sent from the UI; proof cannot be bypassed through the last subtask; `invite_code` only for Owners and Admins |
| P1-1 comments and files | #5 | 07 `task_comments`, `task_files` | tables created with RLS, no client grants, write guards; task file upload re-enabled on the private bucket; timeline errors no longer swallowed |
| P1-2 constraints | #6, #7 | 08 constraints and foreign keys; 09 `tasks.priority` default | 18 CHECK constraints; duplicate `project_members` foreign key removed; `created_by` / `reviewed_by` use SET NULL; composite foreign keys keep tasks and subtasks inside one company; controllers return 400 for out-of-list values |
| P1-3 updated_at | #8 | 10 `private.set_updated_at()` + 7 triggers | `updated_at` is stamped by the database on every update |
| P1-4 progress | #8 | 11 `update_project_progress()` | one formula (completed tasks / total tasks), owned by the database; `recalculateProjectProgress` removed from `task.controller.js`; project status becomes COMPLETED when every task is done |
| P1-5 baseline and docs | this PR | none | `supabase/baseline_after_phase1.sql` (D5) and this status update |

Verification: each migration was rehearsed in a rollback-only block first, then checked after applying
with the matching `supabase/ops/verify_after_NN.sql`. The live test (`server/scripts/phase0-live-test.js`)
passed 40/40 after migrations 09, 10 and 11 and the progress code change, and cleaned up after itself.

Things that went wrong and are worth remembering:
- Migration 08 added `tasks_priority_check` (lowercase) while `tasks.priority` still defaulted to `MEDIUM`.
  The live test caught it on the first run; migration 09 fixed the default. Rehearsal assertion E5 in
  `assert_10.sql` now checks that every single-column CHECK accepts its column default.
- A live-test run that is killed halfway leaves its throwaway rows behind (they are tagged `P0T-<tag>`
  and `p0...<tag>@example.com`); remove them by tag, never by pattern across tags.

Not covered by tests: the live test has no check dedicated to the new project-progress behaviour (only the
rehearsal assertions F1-F5 do); subtask completion no longer changes project progress (decision D1);
no client screen calls the task comment, file or timeline endpoints yet.

Open items outside Phase 1: turn on "Prevent use of leaked passwords" in the Supabase dashboard; confirm
proof images load in the deployed UI; Phase 2 hardening (staging project before real customer data;
avatars and logos are still public by decision B13).
