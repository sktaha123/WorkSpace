# WorkSphere redesign plan

Status: **stage R1 approved (Graphite) and built on `redesign-r1-foundation`; R2 to R6 are proposed.** Writing and visual rules: `anti-slop.md`.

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
- **Type:** Lexend.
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
- Fonts load from Google Fonts, as before.
- No database or API change for R1 to R2. Home may need one small "my work today" endpoint in R3; it will be proposed then.
- Old routes redirect to the new ones so saved links keep working.
- Not yet checked: colour contrast of every pair, screen reader use, performance on a low-end phone.

## 7. Prototype limits

Sample data is invented. Inbox, People, Time, Chat and Settings are placeholders. Sign-in does not authenticate. The buttons "Continue with Google", "Check in" and the workspace switcher do nothing.
