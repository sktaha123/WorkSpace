# WorkSphere redesign plan

Status: **The interface was rebuilt on `redesign-v2-interface` (section 9), which replaces the colour and navigation choices in sections 3 to 5 and 8.** Those sections are kept as history. Writing and visual rules: `anti-slop.md`.

## 1. What is wrong today

From reading the code (`Sidebar.jsx`, `App.jsx`, the page files):

| Problem | Effect on a first-time user |
|---|---|
| Three menu groups ("Dashboards", "Operations", "Company") with 15 entries, all at equal weight | No idea where to start |
| "Task Verifications" (approving work) and "Verification" (company badge) | Two unrelated things with one name |
| Notifications sit under "Company"; Members under "Operations" | Things are not where people look |
| A new account with no company: several pages stop loading data but never leave the loading state | Endless placeholders (not yet reproduced in the browser) |
| The tour points at menu entries | Explains the menu, does not get anything done |

## 2. Principles

1. **Every screen answers "what do I do next?"** Home leads with a short "Do next" list, not charts.
2. **Goals are the spine.** Company, team and personal goals are visibly connected, and work links to them.
3. **One place per thing**, named in the user's words.
4. **One primary action per screen.** "Create" and Ctrl K work everywhere.
5. **Motion explains.** It shows where something went or that it worked. It never delays anyone, and it switches off for reduced-motion users.

## 3. New navigation

| New | Replaces |
|---|---|
| Home | Overview (role-aware: owner, manager, employee) |
| My work | Tasks board |
| Goals (orbit and list views) | OKRs |
| Projects | Projects |
| Inbox | Notifications, Invites, Task Verifications ("Needs your review") |
| People (tabs) | Members, Departments |
| Time (tabs) | Attendance, Leave requests |
| Chat | Realtime chat |
| Settings (bottom) | Company profile, Company verification |

On phones the bottom bar holds the first five. People, Time, Chat and Settings need a "More" menu (not drawn yet).

First run, before anything else: create workspace → invite → first company goal → first task. A user without a company always lands here.

## 4. Visual system

- **Colour:** plain greys, one restrained accent, no gradients and no glows. **Graphite** (recommended) is black and white, so colour only ever means status (green on track, amber at risk, red off track). **Steel** adds a muted blue; **Copper** is warm stone with a muted copper. Each has light and dark; light is the default.
- **Why:** blue-violet accents on tinted dark backgrounds with gradients are widely seen as the default look of generated interfaces ([example](https://dev.to/alanwest/why-every-ai-built-website-looks-the-same-blame-tailwinds-indigo-500-3h2p)). Vercel's [Geist colours](https://vercel.com/geist/colors.md) rely on grey scales with fixed roles; Linear's [2026 refresh](https://linear.app/now/behind-the-latest-design-refresh) moved away from cool, blue-tinted greys and toned down colour.
- **Type:** Instrument Sans.
- **Icons:** our own SVG set. Signature detail: each icon carries one accent "node" that reacts on hover.
- **Loading:** the logo's two strokes, nothing else. Buttons use the same two strokes at small size. Skeletons for page content.
- **Signature visuals:** on sign-in, an example goal receiving a check-in (it follows the real progress rules); the goal alignment map.

## 5. Stages

Each stage is its own branch and pull request, leaving the app usable.

| Stage | Contents |
|---|---|
| R1 Foundation (built, light mode only; dark mode moved to R6) | Colour tokens and light/dark, fonts, icon set, minimal loaders, buttons, inputs, cards, toasts |
| R2 Shell and flow | New navigation, top bar, Ctrl K, first-run setup, the no-company fix |
| R3 Home | Role-aware "Do next", clock in, goal pulse |
| R4 Goals | Orbit map and list, goal detail, check-ins |
| R5 Work | My work board, Projects, create panels and their animations |
| R6 The rest | Inbox, People, Time, Chat, Settings, public pages, removal of the old styles and `lucide-react` |

## 6. Technical notes

- No new runtime dependency is needed: CSS, SVG and one `<canvas>`.
- Fonts: Instrument Sans, our own copy in `client/src/assets/fonts` (see docs/speed-and-reliability.md).
- No database or API change for R1 to R2. Home may need one small "my work today" endpoint in R3; it will be proposed then.
- Old addresses are unchanged, so saved links keep working. Related screens are joined by tabs, not moved.
- Not yet checked: colour contrast of every pair, screen reader use, performance on a low-end phone.

## 7. Prototype limits

Sample data is invented. Inbox, People, Time, Chat and Settings are placeholders. Sign-in does not authenticate. The buttons "Continue with Google", "Check in" and the workspace switcher do nothing.

## 8. What R2 to R5 built

| Area | In the app |
|---|---|
| Navigation | Sidebar (Home, My work, Goals, Projects, Inbox; Team: People, Time, Chat; Settings), top bar with breadcrumb, Ctrl K and Create, phone bottom bar; the menu button covers the rest |
| Tabs | `utils/sections.js`: Home (Today, Reports), Inbox, People, Time, Settings |
| First run | Accounts without a company see the setup steps on company screens; a failed profile load shows a retry instead |
| Home | "Do next" (my tasks, key results due for a check-in, reviews and leave waiting), company goals, mark present, team today. The old dashboard is the Reports tab |
| Goals | Map and List. One company goal sits in the centre; otherwise the company badge does |
| My work | Drag and drop (same status rules as the card menu), "Assigned to me / Everyone" for managers and above |
| Projects and create | Progress rings; new task and new project open in a side panel |

Different from the prototype, on purpose:

- No clock in and out timer: attendance only records "present".
- No tick boxes on Home: completing a task can require review or proof, so a row opens the task instead.
- No celebration on Done, following `anti-slop.md`.
- No new database or API work: every screen uses existing endpoints.

Checked: lint, production build, and the screens in a browser against a local fake API (desktop and phone width, owner, employee and no-company accounts). **Not checked:** against the real backend, with screen readers, or with several hundred goals on the map. Inside pages (goal detail, members, chat and others) still use the old layout; that is R6.

## 9. Version 2 (`redesign-v2-interface`)

The brief: WorkSphere's own look and layouts, shaped by its own workflow, understandable to a first-time user.

| Area | What changed |
|---|---|
| Identity | The pace bar (progress against time) is used for goals, key results, projects and the top bar. Cobalt accent, dark and light themes. See `docs/design-system.md` |
| Navigation | Grouped by the work: Plan, Work, Team. "Task Verifications" is now "Reviews". Without a company only Home and Inbox show |
| Home | A four-step strip (set goals, check in, do the work, review) with live counts, then "Do next" and where the goals stand |
| Reports | Charts and tables moved here from Home. The separate employee leaderboard card is now part of the team table |
| Goals | List by default: who supports whom, on one time axis with one "today" line. Map is the second view |
| My work, Projects | Board with status columns; projects as one list with progress against time |
| Inside pages | One header style, one avatar, plain copy, "goal" instead of "objective" |

Checked: lint, production build, and screens in a browser against a local fake API (dark and light, desktop and phone width, owner, employee and no-company accounts, one drag and drop). **Not checked:** the real backend, screen readers, large data sets, the public and super admin pages.

### Remaining pages

| Page | New layout |
|---|---|
| Members | People list with today's status; a roles panel that explains and filters; pending invitations; inviting opens a side panel. Removing a member now asks first |
| Departments | List beside the chosen team; creating opens a side panel |
| Attendance | Month sheet (people by days) with the chosen day above it |
| Leave | Waiting decisions first, then a filtered record |
| Reviews | Queue beside the task, its note and its proof |
| Notifications, Invitations, bell menu | Grouped by day; plain rows |
| Chat | One left-aligned thread and a calmer conversation list. A members button that did nothing is gone |
| Profile, Company profile, Verification | One settings layout; verification shows its three steps |
| Dialogs | Proof of work uses the shared dialog; destructive confirmations are red |

Removed from Company profile: the address was sent to OpenStreetMap on each keystroke for a map that was never drawn.

Checked: lint, production build, and these screens against a local fake API (desktop and phone width; light theme and employee account on a selection). **Not checked:** the real backend, saving any form, live chat over the socket, screen readers.
