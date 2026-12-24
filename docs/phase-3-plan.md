# Phase 3: OKR module, plan

Status: PLAN for approval. Nothing is built, no migration is applied, no code changed.

## Decisions (D1 to D16)

The product owner delegated the answers: "do whatever you think is good in a professional SaaS application". Every question in `docs/phase-3-okr-decisions.md` is therefore answered with its recommendation. These are recorded as approved-by-delegation, and any of them can be reversed before the stage that depends on it.

| # | Decision |
|---|---|
| 1 | Three levels: company, department, individual. Level is stored on the objective. |
| 2 | One optional parent objective, only at a higher level. No cycles in the chain. |
| 3 | Each objective belongs to one company cycle (name, start, end). Custom dates, quarter and year presets in the UI. Closed cycles are read-only except for Owners. |
| 4 | 1 to 5 key results recommended in the UI, hard limit 10 in the database. |
| 5 | Key-result types: NUMERIC, PERCENT, BINARY. Milestones later. Numeric supports "decrease" targets. |
| 6 | Progress = (current − start) / (target − start), clamped to 0 to 100 for the bar. Raw current value stored. Over-achievement shown as a separate figure. |
| 7 | Objective progress = weighted average of its key results (equal weights by default). Child objectives do not change the parent's number. |
| 8 | Manual check-ins (value, note, optional confidence). History is kept. |
| 9 | OKRs stand alone. Optional links from a key result to projects or tasks are display only. Project progress stays completed tasks / total tasks. |
| 10 | Health status ON_TRACK, AT_RISK, OFF_TRACK. Derived from progress against elapsed time, with a manual override at check-in. |
| 11 | Company objectives: Owner, Admin. Department: Owner, Admin, that department's Manager. Individual: the person, their department Manager, Owner, Admin. Changed 2026-12-13: Employees do not create or edit objectives; they check in on key results they own. Everyone in the company can read all OKRs. |
| 12 | Check-ins: the key-result owner, the objective owner, and anyone who can edit that objective. |
| 13 | Archive objectives that have check-ins. Hard delete only for an empty draft. |
| 14 | Performance reviews are out of scope (Phase 3b). |
| 15 | In-app notifications for overdue check-ins and objectives that become AT_RISK. No new email. |
| 16 | First screens: company OKR page with cycle selector, and "My OKRs". |

## Data model (new tables, all in `public`)

All tables follow the Phase 0 and Phase 1 pattern: RLS on, no privileges for `anon` and `authenticated`, an inert SELECT policy through a `private` helper, a `trg_server_only` guard, `company_id` on every row, foreign keys indexed, and the `updated_at` trigger from migration 10.

- `okr_cycles`: id, company_id, name, start_date, end_date, status (`ACTIVE`, `CLOSED`), created_by. Check: `end_date > start_date`. Unique (company_id, name). Overlap is allowed (a year and a quarter can coexist).
- `objectives`: id, company_id, cycle_id, level (`COMPANY`, `DEPARTMENT`, `INDIVIDUAL`), department_id (required for DEPARTMENT, optional context for INDIVIDUAL), owner_id (profiles), parent_id (self reference), title (1 to 200), description, status (`DRAFT`, `ACTIVE`, `ARCHIVED`), health_override, timestamps. Checks tie level to department_id and owner. A trigger rejects a parent at the same or a lower level, a parent in another company or cycle, and any loop.
- `key_results`: id, company_id, objective_id, owner_id, title, type, start_value, target_value, current_value, unit, weight (greater than 0, default 1), due_date, timestamps. Checks: PERCENT bounds 0 to 100, `target_value <> start_value` for NUMERIC. A trigger caps 10 per objective.
- `okr_checkins`: id, company_id, key_result_id, user_id, value, note (up to 2000), confidence (`ON_TRACK`, `AT_RISK`, `OFF_TRACK`, nullable), created_at. Append only (no update or delete from the API).
- `okr_links` (display only, stage 3d): key_result_id, project_id or task_id (exactly one), company_id. Built differently: projects and tasks point at the goal (`docs/goal-links.md`).

Progress and health are derived. Stored progress columns are avoided, except `key_results.current_value`, updated by the same transaction that inserts the check-in (a trigger on `okr_checkins`) so the two cannot drift. Objective progress is computed in a database view or function (`private`) and called by the server, which keeps one formula in one place, the lesson from Phase 1 D1.

## Permissions (server enforcement, same model as the rest of the app)

The server uses `supabaseAdmin`, so every route checks company membership and role in the controller, using the helpers already used by the project and task controllers. Rules follow D11, D12, D13 and the existing B1 to B13 role rules. Cross-company access is impossible because every query filters by the `companyId` of the verified membership, and each write validates that the referenced department, cycle and owner belong to that company.

## API (under `/api/companies/:companyId/okrs`)

- `GET /cycles`, `POST /cycles`, `PATCH /cycles/:id`, `POST /cycles/:id/close`
- `GET /objectives?cycle=&level=&department=&owner=`, `POST /objectives`, `GET/PATCH /objectives/:id`, `POST /objectives/:id/archive`, `DELETE /objectives/:id` (empty drafts only)
- `POST /objectives/:id/key-results`, `PATCH /key-results/:id`, `DELETE /key-results/:id` (no check-ins only)
- `POST /key-results/:id/checkins`, `GET /key-results/:id/checkins`
- `GET /me` (my objectives and key results)

All inputs are validated, writes are rate limited by the existing limiter, and mutations write to `activity_logs`.

## Stages (one branch, one PR each, approved separately)

| Stage | Content | Needs your approval for |
|---|---|---|
| P3-1 | Migration 13: cycles and objectives (with checks and triggers), rehearsal and assertions | applying 13 |
| P3-2 | Migration 14: key results and check-ins, progress function, rehearsal and assertions | applying 14 |
| P3-3 | Server routes, controllers, validation, notifications, unit tests, extend the live test | merge |
| P3-4 | Client: OKR page, objective detail with check-in history, My OKRs, create and edit forms, empty, loading and error states, role-based controls | merge |
| P3-5 | Optional display links to projects and tasks, polish, docs | merge |

Nothing is applied to the live database without you naming the specific migration file.

## Risks and notes

- Free plan: no automatic backups. Take and verify a backup before applying each migration (`npm run backup`, `npm run backup:verify`).
- No second project exists, so migrations are rehearsed with the rolled-back `DO` block pattern and the live test, as before.
- The loop and level checks are done in triggers because a CHECK constraint cannot read other rows.
- Row counts will be small for a long time, so no materialised progress and no extra indexes beyond foreign keys.
- The client has no UI tests. P3-4 will be checked in a browser and by lint and build.
- Known unrelated bug left alone: the `AuthLayout.jsx` logo click calls an undefined `navigate`.

## Next step

Approve this plan, or change any decision above. Then P3-1 starts: I write migration 13 and its rehearsal files and show them to you before anything is applied.
