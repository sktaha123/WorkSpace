# Phase 4 - UI/UX audit and professional SaaS polish: plan

Status: PLAN for approval. No client code has been changed for this phase. This document only measures the current state and proposes how to work.

Owner decisions are marked **DECISION**. Anything I could not verify is marked **UNVERIFIED**.

## 1. Goal

Make WorkSphere feel like one professionally engineered product instead of several screens built at different times. "Professional SaaS grade" is defined here as five checkable properties, not as taste:

1. **One design system.** Colours, type, spacing, buttons, inputs, modals, badges, empty and loading states come from one shared set, not per-page copies.
2. **Reliable states.** Every screen has a loading state, an empty state and an error state, and a crash in one screen never blanks the whole app.
3. **Accessible.** Keyboard operable, visible focus, labelled controls, zoomable, readable text sizes, reduced-motion respected.
4. **Responsive.** Every screen works at phone, tablet and desktop widths without horizontal scroll.
5. **Maintainable.** No dead code, no lint noise, no duplicated modals, and a way to catch regressions.

Out of scope: new product features, changes to business logic, database or API changes, a rebrand (logo, name, colour identity stay unless you decide otherwise).

## 2. Baseline: what I measured (read-only, branch `phase-4-audit-plan` from `main`)

All numbers come from searching the client source, not from judging screens by eye. Counts by pattern are approximate (a multi-line tag can be missed), so treat them as a size of the problem, not an exact tally.

| Area | Finding |
|---|---|
| Size | 26 page files, about 10,500 lines across pages, components and layouts. Largest: Dashboard 768, Tasks 724, CompanyProfile 586, RealtimeChat 571, Departments 517. |
| Lint | 80 warnings: 76 unused variables or imports, 2 hook dependency warnings, 2 "only export components" warnings. No errors. |
| Design tokens | `index.css` defines surface, text, border and shadow tokens (`--ws-*`). The accent colours are not tokens: the lime `#a3e635` appears 90 times and its dark pair `#3f6212` 56 times as literals in JSX, plus red, amber and blue literals. Changing the brand accent today means editing about 150 places. |
| Modals | Shared `Modal.jsx` is used by 8 files. 4 overlays are hand-built instead (`TaskVerificationModal`, two inside `TaskVerifications`, and the mobile sidebar backdrop), so focus handling and look differ. |
| Native dialogs | Browser `confirm()` or `alert()` is still used in 4 files (`Departments`, `MembersPage`, `ObjectiveDetail`, `CycleModal`). |
| Error handling | No React error boundary anywhere: an uncaught render error blanks the whole screen. 71 `catch` blocks in pages, only about 40 are followed by a toast or an error state, so roughly 30 may only log to the console (UNVERIFIED, needs reading each). |
| Page titles | The browser tab title never changes per page (0 uses of `document.title`). |
| Loading states | Pages with no skeleton at all: Dashboard, Profile, RealtimeChat and the auth pages. |
| Accessibility | Viewport meta has `maximum-scale=1, user-scalable=no`, which blocks pinch zoom (fails WCAG 1.4.4). No `focus-visible` styles and no `prefers-reduced-motion` handling in `index.css`; 24 uses of `outline-none` against 17 focus rings. 107 form controls, only 24 carry an `id` or `aria-label` (labels linked with `htmlFor` are not counted, so the real gap is smaller). About 130 buttons have no `type`, so inside a form they submit it by accident. 148 uses of `text-[9px]` or `text-[10px]`, below a readable minimum. 6 images without `alt`. |
| Dead code | `Login.jsx` and `Register.jsx` are routed but never shown: `AuthLayout` renders no `Outlet` and has its own form. About 220 lines of duplicate auth logic. The logo in `AuthLayout` header needs a click-target check (a bug I noted earlier, UNVERIFIED). |
| Performance | Charts bundle is 373 KB, React vendor 239 KB, Supabase 199 KB, CompanyProfile page 158 KB. Two Google Fonts (Inter and Plus Jakarta Sans) loaded through a CSS `@import`, which blocks rendering and sends visitors' IP addresses to Google. |
| Responsiveness | 30 of the component and page files use responsive classes. 148 tiny-text uses and fixed layouts suggest gaps, but no screen has been tested at phone width except the OKR screens (done in Phase 3). |
| Tests | The client has no test runner. Nothing catches a UI regression automatically. |

## 3. Approach

Audit first, then fix by theme, not screen by screen. Fixing a page at a time would repeat the inconsistency this phase exists to remove.

### Stage P4-1: audit (read-only, no code change)
- Walk every route at 375, 768 and 1280 px as Owner, Manager and Employee (throwaway accounts, the same approved pattern as Phase 3, removed afterwards with baseline counts checked).
- For each screen record: layout problems, missing states, inconsistent components, contrast, keyboard path, console errors.
- Run an automated accessibility scan (axe) in the browser per screen. **DECISION**: this needs a browser-injected script, no repo dependency. I will not install anything without your OK.
- Output: `docs/phase-4-audit-findings.md`, a table of findings with severity (blocks use / hurts quality / cosmetic) and the theme each belongs to.
- Exit: you review the findings and set priorities.

### Stage P4-2: design foundation
- Move the accent and status colours into tokens, add the type scale, spacing rule, radius and shadow rules to one place.
- Document the system in `docs/design-system.md` (short: tokens, components, when to use which).
- Extract shared components only where three or more screens repeat the pattern: Button, Input and Select with label, Badge, ConfirmDialog, EmptyState, PageHeader. The OKR components already follow `ws-*` classes and become the reference.
- Exit: build passes, no visual change yet except where a token replaces an identical literal.

### Stage P4-3: robustness and accessibility
- Add an error boundary at app and route level with a recovery screen.
- Replace native `confirm()` and `alert()` with `ConfirmDialog`.
- Migrate the 4 hand-built overlays onto the shared modal (focus trap, Escape, scroll lock, restore focus).
- Remove the zoom block from the viewport meta, add `focus-visible` rings, `prefers-reduced-motion`, a minimum text size, labels for every control, `alt` text, button `type`.
- Per-page document titles.
- Remove dead `Login.jsx` and `Register.jsx` after confirming nothing renders them, clear the 80 lint warnings.
- Exit: axe scan has no serious or critical findings on the audited screens, lint clean.

### Stage P4-4: screen pass
- Apply the system to screens in order of use: Dashboard, Tasks, Projects, Members, Departments, Attendance and Leaves, Company pages, Chat, Profile, Super Admin, auth screens.
- Add the missing loading, empty and error states.
- Fix responsive gaps found in P4-1.
- One PR per group of 2 to 4 related screens so each is reviewable.

### Stage P4-5: performance and guardrails
- Self-host or preload fonts and drop to the weights actually used; lazy-load the charts bundle where the dashboard allows.
- Add a small client test setup (Vitest and Testing Library) covering the shared components and the OKR utilities. **DECISION**: adds dev dependencies, so it needs your approval.
- Optional: add the axe check and a build-size budget to CI.

## 4. Decisions needed from you

1. **Visual direction.** Keep the current identity (white surfaces, lime accent, dark sidebar tone) and make it consistent, or change it? My recommendation: keep it. It is distinctive enough, the problem is consistency, and a rebrand would add risk and delay with no product gain.
2. **Scope of "entire UI".** Every screen in P4-4, or only the screens customers see daily first (Dashboard, Tasks, Projects, OKRs, Members) and the rest later? My recommendation: daily screens first, in separate PRs, so something shippable lands early.
3. **Dependencies.** Allow Vitest and Testing Library in P4-5, and an axe scan during P4-1? My recommendation: yes to both, dev-only.
4. **Dark mode.** Not present today. Out of scope unless you want it, and if you do it belongs after the token work, not before.
5. **Phase 3 remainder.** P3-5b (user guide, Manager role pass, notification end-to-end) is not finished. My recommendation: finish it before P4-3, since the Manager pass overlaps with the P4-1 audit and can share the throwaway accounts.

## 5. Risks

- A visual change on pages with no tests can break behaviour. Mitigation: no logic changes in the same commit as styling, a browser check per screen, small PRs.
- The design system can become over-engineered. Mitigation: extract a component only after three real repeats.
- Large pages (Dashboard 768 lines, Tasks 724) are costly to restyle safely. Mitigation: split them only where it is needed for the shared components.
- Estimates: I do not give a calendar date. P4-1 is the only stage whose size I can judge now (about one long session); the others depend on what the audit finds.

## 6. Verification for every stage

Lint, build and server tests pass, browser check at the three widths on the changed screens, throwaway data removed with baseline counts confirmed (companies 4, profiles 8, auth users 8, tasks 18, OKR tables 0), and a statement of what was not verified.

## 7. Approval

Nothing in this plan starts until you approve it. I will start with P4-1 only, since it changes no code.
