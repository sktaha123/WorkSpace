# Phase 3: OKR module, decisions needed

Status: DRAFT for the product owner. Nothing here is built. No schema, server or client code changes until each decision is answered and the plan is approved.

## What exists today (verified in the repo)

- No OKR tables, endpoints or screens. The only OKR mentions are in docs and the product tour text.
- Company roles: `OWNER`, `ADMIN`, `MANAGER`, `EMPLOYEE` (company membership), with the approved rules B1 to B13 (multiple Owners, Admins cannot modify Admins, and so on).
- Existing building blocks: `companies`, `departments`, `projects`, `tasks` (with `project_id`), `profiles`, `notifications`, `activity_logs`.
- Project progress is completed tasks divided by total tasks (Phase 1, D1), computed in the database. That decision said Phase 3 would replace project progress with key-result progress. Decision 9 below settles whether it does.

Each question has a recommendation. A short answer such as "all recommended" is enough.

## A. Structure

**1. Levels.** What can an objective belong to?
- A. Company, department and individual objectives, with a company objective able to parent department ones, and so on.
- B. Company and individual only.
- C. Flat list per company, no levels.
- Recommendation: **A**, with the level stored on each objective. It matches "align organizational objectives with departmental and individual goals" in the product description.

**2. Alignment.** Can an objective link to a parent objective (cascading)?
- Recommendation: yes, one optional parent, limited to a higher level (individual to department to company). One parent only. No cycles.

**3. Cycles.** Are objectives scoped to a period?
- Recommendation: yes. A `cycle` (name, start date, end date, e.g. "2027 Q1") per company. Every objective belongs to one cycle. Cycles can be closed, which makes their objectives read-only.
- Open: allowed lengths (quarter, half-year, year, custom)? Recommendation: custom dates, with quarter and year presets in the UI.

**4. Key results per objective.** Any limit?
- Recommendation: 1 to 5 recommended in the UI, hard limit 10 in the database. Not enforced at 3 to 5 so people are not blocked.

## B. Measuring progress

**5. Key-result types.** What can a key result measure?
- A. Numeric: start value, target value, current value (e.g. 40 to 100 customers).
- B. Percentage: 0 to 100.
- C. Binary: done or not done.
- D. Milestones: a checklist.
- Recommendation: **A, B and C** at launch. Milestones can come later. Numeric must allow targets lower than the start (e.g. reduce churn from 8 to 4).

**6. Progress formula.** Key result progress = (current − start) / (target − start), clamped to 0 to 100%?
- Recommendation: yes, clamped for display. Store the raw current value. Allow over-achievement to be visible as a separate figure above 100% (a "stretch" badge) instead of changing the progress bar.

**7. Objective progress.** How is it computed from its key results?
- A. Simple average of key results.
- B. Weighted average (each key result has a weight, default equal).
- C. Also counts progress of child objectives (cascading roll-up).
- Recommendation: **B** with equal weights by default. Child objectives do not change the parent's number; they are shown beside it. Roll-up through levels is the point where OKR tools often become confusing and wrong. Choose C only if you want it deliberately.

**8. Who updates progress?** Manual check-ins, or automatic?
- Recommendation: manual check-ins (a new value plus an optional note and confidence). Every check-in is kept as history, so the trend can be shown.

**9. Link to tasks and projects.** Should key results connect to the existing work?
- A. No link, OKRs stand alone.
- B. A key result can optionally link to projects or tasks, and "completed tasks" can drive a key result automatically.
- Recommendation: **A first**, then add optional links (shown only, not driving progress) in the same phase. Automatic driving mixes two formulas and made the Phase 1 progress mismatch we just fixed. Project progress stays as it is today under this choice. Please confirm.

**10. Confidence and status.** Do you want a health status (on track, at risk, off track)?
- Recommendation: yes. Derived by default from progress against elapsed time in the cycle, with a manual override and a note at check-in.

## C. Permissions

Roles referenced: OWNER, ADMIN, MANAGER, EMPLOYEE.

**11. Who creates and edits objectives?**

| Level | Recommended create/edit | Recommended view |
|---|---|---|
| Company | Owner, Admin | Everyone in the company |
| Department | Owner, Admin, and the Manager of that department | Everyone in the company |
| Individual | The person themselves; their department Manager; Owner, Admin | Everyone in the company |

- Open: should EMPLOYEE be allowed to create their own individual objectives? Recommendation: yes, but a Manager can edit or archive them.
- Open: are OKRs visible to everyone company-wide (the usual practice, since transparency is the point) or only to the people involved? Recommendation: company-wide read access for all levels.

**12. Who can check in on a key result?** The key result's owner, the objective's owner, and anyone who can edit that objective. Recommendation as stated.

**13. Deletion.** Hard-delete or archive?
- Recommendation: archive only for objectives with check-in history. Hard delete allowed only for an empty draft. Closed cycles are read-only for everyone except Owner.

**14. Performance reviews.** The earlier plan mentions "OKRs and performance reviews" together. Are reviews part of Phase 3?
- Recommendation: **no**. Phase 3 is OKRs only. Reviews need their own decisions (rating scales, who sees reviews, privacy), so they become Phase 3b after OKRs are working.

## D. Product details

**15. Notifications.** Use the existing notifications for: a check-in is overdue, an objective goes "at risk", a cycle is closing?
- Recommendation: yes for the first two. No emails in this phase (email stays Supabase auth mail only).

**16. Reporting.** What should the first screen show?
- Recommendation: a company OKR page: cycle selector, objective cards with progress and status, drill into key results and check-in history. A per-person "My OKRs" page. Export and charts later.

**17. Existing data.** There are no OKR records, so there is nothing to migrate.

## What I will do after your answers

1. Write the Phase 3 plan: tables (`okr_cycles`, `objectives`, `key_results`, `okr_checkins`), row-level security following the Phase 0 pattern (no client table grants, server-side write guards, `private` helpers), API routes, tests and the UI screens.
2. Write each database change as a numbered migration file and rehearse it before you approve applying it.
3. Build in small stages, one branch each, with the same review and merge steps as before.

## Quick answer format

Reply with one line per number, for example: `1 A, 2 yes, 3 custom dates, 4 ok, 5 A+B+C, 6 yes, 7 B, 8 manual, 9 A, 10 yes, 11 as recommended but employees can't create, 12 ok, 13 ok, 14 no, 15 yes, 16 ok`. Or "all recommended".
