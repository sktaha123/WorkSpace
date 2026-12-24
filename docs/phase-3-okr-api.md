# Phase 3: OKR API (stage P3-3)

Base path: `/api/companies/:companyId/okrs`. Every route needs a signed-in, active member of the company (same middleware as the rest of the API). Structure and integrity are enforced by the database (migrations 13 and 14); who may do what is enforced by `server/utils/okr.js` and `server/controllers/okr.controller.js`. The browser cannot read or write the OKR tables or progress views directly (verified in the live test).

## Routes

| Method and path | Who | Notes |
|---|---|---|
| `GET /cycles` | any member | newest first |
| `POST /cycles` | Owner, Admin | `{ name, start_date, end_date }`; name unique per company |
| `PATCH /cycles/:cycleId` | Owner, Admin | a closed cycle: Owner only |
| `POST /cycles/:cycleId/close` | Owner, Admin | 409 if already closed |
| `GET /objectives` | any member | filters `cycle`, `level`, `department`, `owner` (`me` allowed), `status`; each item carries `progress` and `owner`; capped at 500 (`truncated` flag) |
| `POST /objectives` | see rules | `{ cycle_id, level, title, description?, department_id?, owner_id?, parent_id?, status? }`; owner defaults to the caller; status defaults to `DRAFT` |
| `GET /objectives/:id` | any member | objective, progress, owner, parent, children, key results with progress, `permissions.canManage`, per key result `canCheckin` and `last_checkin_at` (time of the newest check-in, `null` when none), and `work` (linked projects and tasks, `docs/goal-links.md`) |
| `PATCH /objectives/:id` | see rules | `title`, `description`, `status`, `health_override` (null clears), `owner_id`, `parent_id`. Level, cycle and department are fixed after creation |
| `POST /objectives/:id/archive` | see rules | |
| `DELETE /objectives/:id` | see rules | only an empty draft (no key results, no children) |
| `POST /objectives/:id/key-results` | see rules | `{ title, type, start_value?, target_value?, weight?, unit?, due_date?, owner_id? }` |
| `PATCH /key-results/:id` | see rules | `current_value` and `type` cannot be edited (current value moves only by check-in) |
| `DELETE /key-results/:id` | see rules | only without check-in history |
| `GET /key-results/:id/checkins` | any member | newest first, 200 max, with author |
| `POST /key-results/:id/checkins` | see rules | `{ value, note?, confidence? }`; response includes the updated key result and objective progress |
| `GET /me` | any member | my objectives and key results (each key result also carries `last_checkin_at`); defaults to active cycles, or `?cycle=` |

Errors: 400 invalid input, 403 not allowed, 404 not found (also for another company's ids), 409 conflict (duplicate name, still referenced, already closed).

## Rules (decisions D3, D11, D12, D13, D15)

- **Company objective:** Owner, Admin.
- **Department objective:** Owner, Admin, and that department's manager.
- **Individual objective:** their department's manager, Owner, Admin, and the owner themself when they are a Manager. Employees do not create or edit goals (changed 2026-12-13).
- **Check-in:** the key result's owner, the objective's owner, or anyone who can manage the objective.
- **Closed cycle:** read-only for everyone except an Owner (a Super Admin counts as Owner, as elsewhere). This includes check-ins.
- **Archived objective:** read-only. Restore it (`PATCH` status) first; restoring is the one change allowed.
- **Delete:** an empty draft only; everything else is archived. A key result with check-ins cannot be deleted.
- **Notification:** when a check-in moves an objective into AT_RISK or OFF_TRACK from another health value, the objective's owner gets an in-app notification (type `OKR`), unless they made the check-in.
- **Audit:** each change writes a row to `activity_logs` (best effort, never fails the request).

## Interpretations and assumptions to confirm

1. **"That department's manager"** is taken as: the user named in `departments.manager_id`, or a MANAGER whose own membership is in that department. Both exist in the data model; the decision text did not say which.
2. **Archived objectives are read-only** and new objectives default to **DRAFT** (publish with status ACTIVE). Both follow from D13 but are not spelled out there.
3. **The health notification fires for OFF_TRACK too**, not only AT_RISK (D15 said "at risk"); getting worse should not be silent.
4. **Overdue check-in reminders are not built.** They need a scheduler, and this project has none (Render runs one web process). Options when you want them: a scheduled job, or computing "overdue" in the client from the last check-in date with no notification. Decide later; nothing here blocks it.
5. Health margins (10 and 25 points) are the migration 14 assumption.

## Tests

- `server/test/okr.test.js`: 11 unit tests for the permission matrix, closed and archived rules, and input validation.
- `server/scripts/phase0-live-test.js` O1 to O9: the same rules against the live project with real accounts (roles, tenant isolation, formula, notifications, closed cycles, no direct table access).
