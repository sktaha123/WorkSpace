# Phase 4, stage P4-1: audit findings

Status: audit complete, no client code changed. Findings need your prioritisation before P4-2.

## How this was done, and its limits

- Local dev app (client on 5173, API on 5000) against the live Supabase project, with three throwaway accounts (Owner, Manager, Employee) in one company named `P0 UI TEST ...`. Removed afterwards; baseline counts confirmed (companies 4, profiles 8, auth users 8, tasks 18, OKR tables 0).
- Every route was opened at desktop width (about 1024 px) as Owner. Mobile width (375 px) was checked for 15 routes as Owner. Manager and Employee were checked for route access and navigation.
- An in-page script measured, per route: unlabelled form controls, unnamed buttons, images without `alt`, text under 11.5 px, touch targets under 32 px, horizontal overflow, heading count, document title. A second script timed page readiness and API calls. Focus visibility was tested on 22 controls of the Dashboard.
- **Not done:**
  - **Axe:** the planned axe scan was not run, because it would mean downloading a third-party script into the page, and the plan only said it needed your OK. The in-page checks above approximate part of it. Colour contrast was not measured.
  - **Seeded data:** the test company had OKRs only. Tasks, Projects, Chat and Attendance were seen empty, so their populated states (cards, tables, long names, many rows) were not audited.
  - **Tablet width:** 768 px was not run separately.
  - **Skipped routes:** Public company and profile pages, the Super Admin panel as a real Super Admin, Create Company, the forgot and reset password screens, and the Register tab.
  - **Screenshots:** only about 8 screens were looked at visually. The rest were measured by script.
  - **Keyboard and screen reader:** no full keyboard-only walkthrough and no screen reader test.

Severity: **A** blocks or misleads users, **B** hurts quality or accessibility, **C** cosmetic or tidy-up.

## Findings

### Performance (new, and the largest user-visible problem)

| # | Sev | Finding |
|---|---|---|
| F1 | A | Every first screen waited 2 to 4 seconds before real content appeared. Individual API calls took 1 to 5 s, one took 12.8 s (Tasks). Members fires 7 API calls and Tasks 7 on load. Measured on the developer machine with the API running locally and the database remote, so network distance to Supabase is a likely cause. **The cause was not isolated.** It could also be the server doing several sequential database round trips per request (authentication, membership check, then the query). This needs a server-side timing check before any UI work can hide it. |
| F2 | B | Loading placeholders do not match the layout they stand in for (Departments shows three bare cards with no page header, Dashboard on mobile shows a large empty block for over 5 s). Dashboard, Profile and Chat have no skeleton code at all. |

### Accessibility

| # | Sev | Finding |
|---|---|---|
| F3 | B | Pinch zoom is disabled (`maximum-scale=1, user-scalable=no` in `index.html`). Fails WCAG 1.4.4 and hurts low-vision users on phones. |
| F4 | B | Focus is hard to see: of 22 focusable controls on the Dashboard only 3 showed any focus outline or ring. `index.css` has no `focus-visible` rule. There is no skip-to-content link. |
| F5 | B | Form controls without an accessible name appear on almost every page: the global search box, filter `select`s (Dashboard, Tasks, Departments, Company verification), the Attendance date and name filter, the chat message box. On the sign-in page both fields have a visible label that is not linked to the input, so screen readers announce nothing. |
| F6 | B | Chat has no page heading and two icon-only buttons with no name. Members, Company Profile and Chat had no `h1` at first render (Members and Company Profile did have one after loading). The sign-in page has no `h1`. |
| F7 | B | Text under 11.5 px on 8 desktop screens, up to 17 elements on the Dashboard at phone width (code count: 148 uses of `text-[9px]` or `text-[10px]`). |
| F8 | C | Touch targets under 32 px: 4 to 10 per screen (icon buttons, small links). Most are the sidebar and header icons shared by every page. |
| F9 | C | The browser tab title is the same on every page, which hurts tab switching, history and screen-reader orientation. |

### Robustness and consistency

| # | Sev | Finding |
|---|---|---|
| F10 | A | Role-restricted screens show their controls to roles who cannot use them, and one fails silently. The server enforces permissions correctly (checked: `/superadmin` data requests return 403, company profile update is limited to Owner and Admin), so this is not a security hole, but: a Manager or Employee can open the Super Admin page, which renders an empty panel with all counters at 0 and no "no access" message; Company Verification offers "Submit Verification Request" to Manager and Employee; Company Profile shows "Save Changes" to Manager. Compare `/verifications`, which correctly shows an "Access Restricted" page to an Employee. Two patterns for the same situation. |
| F11 | B | Unknown URLs silently redirect to the Dashboard instead of showing a not-found page, so a mistyped or stale link looks like it worked. |
| F12 | B | No error boundary: an uncaught render error blanks the whole app (code review; not provoked in the browser). |
| F13 | B | Four hand-built overlays plus the shared modal; native `confirm()` or `alert()` in 4 files (code review). |
| F14 | C | The Login and Register pages are routed but never rendered (`AuthLayout` shows its own form). Duplicate auth logic, about 220 lines. |

### Responsive

| # | Sev | Finding |
|---|---|---|
| F15 | A | No page had horizontal scroll at 375 px (good). But on Members at phone width the table is cut off: the Attendance column is clipped and Joined and Actions (including the remove-member button) are out of sight with no hint that the table scrolls. |
| F16 | B | The Kanban column titles truncate at about 800 px ("UNDER REVI..."). The Kanban board has a "swipe sideways" hint on phones (good pattern, not used by the Members table). |
| F17 | B | One element extends past the viewport on the Dashboard (all widths) and on Company Verification; not identified by name. |

### Visual consistency (limited: about 8 screens looked at)

| # | Sev | Finding |
|---|---|---|
| F18 | B | The broad style is consistent (white cards, lime primary, dark text, same sidebar and header). The accent and status colours are literals in about 150 places instead of tokens, so the system cannot be changed centrally. |
| F19 | C | Empty states differ: some have an icon, title and call to action (Projects), some only a line of grey text (Kanban columns, Chat). |

### Positives worth keeping

Sidebar and header are consistent and responsive on phones; no horizontal page scroll on any of the 15 routes tested at 375 px; images all have `alt`; the Employee "Access Restricted" page and the phone Kanban hint are good patterns to copy; OKR screens already use the shared `ws-*` classes and shared modal.

## Proposed order (for your decision)

1. **F1 first, but outside the UI.** A server and database timing check (which calls are slow and why), since no front-end polish will make a 3-second page feel professional. This is a performance task on the API and is the one finding that is neither design nor accessibility.
2. **P4-2** design tokens and shared components, then **P4-3** quick wins that are cheap and visible: F3, F4, F5, F6, F9, F10, F11, F12, F13, F14.
3. **P4-4** screen pass including F2, F7, F15 to F19, with the populated-state audit done at that point (needs a richer test fixture: projects, tasks, members, chat messages).

Questions that change the plan: whether F1 should be its own investigation before P4-2 (my recommendation: yes), and whether you want a Super Admin account in the audit later, since I did not use one.

## Status after P4-2 and P4-3 (branches `phase-4-design-foundation`, `phase-4-robustness`)

| Finding | Status |
|---|---|
| F3 pinch zoom | Fixed (P4-2) |
| F4 focus visibility | Fixed globally (P4-2); the modal now also moves, traps and restores focus (P4-3) |
| F5 unnamed controls | Fixed on the pages audited (search, filters, auth fields, chat, members, attendance, departments, tasks, dashboard). Re-measured as Manager: 0 unnamed controls on 7 of 8 routes; Members was fixed afterwards. Other screens not re-measured |
| F6 headings | Chat title is now an `h1`. The sign-in page still has no `h1` |
| F9 tab titles | Fixed (one title per route) |
| F10 role-restricted screens | Fixed for Super Admin, Company Verification, Company Profile (read-only below Admin) and the sidebar link. Restricted roles no longer call endpoints that answer 403 |
| F11 unknown URLs | Fixed: "Page not found" screen inside the app |
| F12 error boundary | Fixed: app level and route level, resets on navigation. Tested with a temporary crashing route (removed) |
| F13 overlays and native dialogs | All 7 native `confirm()` calls replaced by an in-app dialog. The 3 hand-built overlays in Task Verifications are not migrated yet |
| F14 dead auth pages | Removed. `/register` now opens on Create Account |
| Modal backdrop not covering the sidebar | Fixed (the fade-in left a CSS transform behind) |
| F1, F2, F7, F8, F15 to F19 | Not started (P4-4) |
| Lint | 80 warnings reduced to 37 by removing unused imports; the rest are unused variables to review by hand |

## P4-4, first batch: Dashboard, Tasks, Projects, Members (branch `phase-4-screen-polish`)

- Shared `PageHeader` and `EmptyState` components; the other screens have not moved to them yet.
- Members: card list below 768 px, so no column is cut off.
- Tasks: cards are no longer squeezed (two columns until 1280 px); priority colours now show (values are stored lowercase); "Unassigned" instead of "Assigned".
- Projects: deadlines now show (they are saved as `due_date`); a zero budget no longer prints "0"; cards open with the keyboard; form labels are linked.
- Dashboard: light header, KPI labels no longer truncated, stage total no longer counts overdue tasks twice.
- Checked at 1024 px and 375 px as Owner. Not checked: Manager and Employee views of these four screens, tablet width, keyboard-only pass.
- Still open: text under 11 px elsewhere on the Dashboard tabs, chart colours as literals, loading skeletons that do not match the new layouts, the remaining screens.
