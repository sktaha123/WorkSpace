# Phase 3, stage P3-4: OKR screens, plan

Status: APPROVED and BUILT (see "Built and verified" at the end). The API it uses is merged and documented in `docs/phase-3-okr-api.md`.

## Existing client, verified

- React 19, Vite, Tailwind 4, `react-router-dom` 7, `axios` instance in `src/services/api.js` (adds the Supabase token), `react-hot-toast`, `lucide-react`.
- Pages are lazy-loaded in `src/App.jsx` under `MainLayout`; navigation is the `Sidebar.jsx` list; design classes `ws-card`, `ws-btn-primary`, `ws-btn-secondary`, `ws-badge-*`, `ws-input`; shared `Modal.jsx`, `SkeletonLoader.jsx`; role flags from `usePermissions()`; active company from `useAuth()`.
- No client test runner exists. I will not add one in this stage (new dependency, separate decision). Checks are lint, build and a browser pass.

## Screens

1. **OKRs page, `/okrs`** (new sidebar item "OKRs", Dashboards group, after Overview)
   - Header: cycle selector (defaults to the active cycle that contains today, else the newest), segmented switch **All objectives | My OKRs**, level filter chips (All, Company, Department, Individual), **New objective**.
   - Owner and Admin also see **Manage cycles** (create, rename or change dates, close).
   - Objectives grouped by level (Company, then Department, then Individual). Card: title, owner, status badge (Draft, Archived), health badge (on track, at risk, off track), progress bar with a marker for time elapsed in the cycle, key result count, link to detail.
   - **My OKRs** view: my objectives plus the key results I own, each with a quick **Check in**.
   - States: loading skeletons; no cycle yet (Owner/Admin get a "Create the first cycle" button, others a plain message); empty cycle; error with retry; closed cycle shows a read-only banner.
2. **Objective detail, `/okrs/:objectiveId`** (the notification link already points here)
   - Header: parent breadcrumb, title, badges, progress and elapsed bar, owner, description, cycle dates.
   - Actions menu (Edit, Archive or Restore, Delete when an empty draft) shown only when the server says `permissions.canManage`.
   - Key results table or cards: type, current / target with unit, progress bar (raw figure shown when above 100% or below 0), weight, owner, due date. **Check in** shown when `canCheckin`. Expandable history (loaded on open).
   - Add key result (managers of the objective). Child objectives list. Closed cycle and archived banners.
3. **Modals** (existing `Modal.jsx`): cycle, objective (create and edit), key result (create and edit; type fixed after creation; PERCENT and BINARY hide fields they do not use), check-in (value, optional note, optional confidence; type-aware input: slider or number for percent, done toggle for binary).

## Files

- Pages: `src/pages/Okrs.jsx`, `src/pages/ObjectiveDetail.jsx`
- Components: `src/components/okr/` with `ProgressBar`, `HealthBadge`, `ObjectiveCard`, `CycleModal`, `ObjectiveFormModal`, `KeyResultFormModal`, `CheckinModal`, `CheckinHistory`
- `src/services/okrApi.js` (one function per route), `src/utils/okr.js` (formatting, labels, level and health styles, default cycle choice)
- Edits: `App.jsx` (two lazy routes), `Sidebar.jsx` (one item), tour text only if a step fits (otherwise untouched)

## Decisions I am making (tell me if you disagree)

1. **The server is the authority for permissions.** The detail screen uses `permissions.canManage` and `canCheckin` from the API. On the list screen, **New objective** is shown to everyone (Employees can create their own); the level choices are narrowed by role as a convenience (Owner and Admin: all; Manager: department and individual; Employee: individual), and a server refusal is shown as a toast with the server's message. The client never decides access.
2. **No new dependency.** Progress bars and badges are plain Tailwind, in the existing style. No charts in this stage; the check-in history is a list.
3. **Style:** same cards, spacing and typography as Projects; minimal, no decorative extras. Phase 4 is the polish pass.
4. **My OKRs is a view of `/okrs`**, not a second sidebar item, to keep navigation short.
5. **Owner and department pickers** reuse the existing members and departments endpoints (verified when I build).

## Verification

- `npm run lint` and `npm run build`.
- A browser pass of every screen against a local dev server. That needs a signed-in user, so I would create **throwaway accounts and OKR data** with a script (the same pattern as the live test: random passwords held in memory, named `P0 TEST`, deleted afterwards, baseline counts re-checked). I will not type any of your real credentials. **I need your OK for this**, because it briefly writes test rows to the live project.
- Not covered: automated UI tests (no runner), real-device mobile testing (I can check a narrow viewport in the browser).

## Stages

| Step | Content |
|---|---|
| P3-4a | API wrapper, utils, shared components, route and sidebar item, OKRs page (read-only list, filters, My OKRs) |
| P3-4b | Objective detail, key results display, check-in modal and history |
| P3-4c | Create and edit forms (cycle, objective, key result), archive, delete, closed and archived states |
| P3-5 | Optional display links from key results to projects and tasks, polish |

One branch and one PR for P3-4 (reviewable in these three commits), merged after your approval.

## Built and verified

Built as planned in one branch (`phase-3-okr-ui`): `/okrs` (cycle selector, All objectives and My OKRs, level filters, cycle manager), `/okrs/:objectiveId` (progress against elapsed time, key results, check-in modal and history, edit, archive, restore, delete, child objectives), forms for cycle, objective and key result. No new dependencies. The client never decides access: it hides controls from `permissions.canManage`, each key result's `canCheckin` and the cycle status, and shows the server's message on a refusal.

Checked on 2026-12-11 with `npm run lint` (no findings in the new files), `npm run build`, and a browser pass against the live project with throwaway accounts (Owner, Manager, Employee in one `P0 UI TEST` company, removed afterwards; baseline counts confirmed). Exercised: list and grouping, progress arithmetic (47.5% and 55% match the weighted formula), check-in with history, add key result, create department and individual objectives, My OKRs, closed-cycle banner and read-only behaviour, Employee restrictions (no manage buttons, check-in only on own key results, individual level only), Employee create and delete of an own draft, edit with manual health override, archive and restore, create and close a cycle, not-found page, mobile width (no horizontal overflow).

Bugs found by that pass and fixed before this commit: a flash of "No OKR cycle yet" before cycles loaded; "No owner" on My OKRs cards; Check in offered to non-Owners in a closed cycle; health badge wrapping onto two lines; stale parent after changing level in the create form.

Not covered: the Manager role in the browser (only the Owner and Employee were driven; the Manager rules are covered by the API tests O1 to O9), automated UI tests (the client has no test runner), a real phone, keyboard-only and screen-reader passes, and the in-app notification link (the API creates it and the route exists, but I did not trigger a real health change through the UI).
