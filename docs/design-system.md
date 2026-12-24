# WorkSphere design system

Short on purpose. The source of truth is `client/src/index.css`. If this page and that file disagree, the file wins; fix this page.

## Direction

WorkSphere is about **progress against time**, and the interface is built around showing it.

- **The pace bar** is the signature: a bar (how much is done) with a marker (today, the share of time that has passed). Goals, key results, projects and the top bar all use it. A bar that reaches the mark is keeping pace.
- Flat neutral surfaces, hairline borders, tight corners taken from the angular logo mark.
- One accent, deep red, for actions, selection and "today". Ordinary progress and stages are neutral, delete buttons are outlined, and slow, soft aurora curtains (red, amber, rose, violet, teal) (`components/Aurora.jsx`) drift behind the app; they hold still for reduced motion, and people can turn them and the see-through panels off (account menu, or Profile, Appearance). Green, amber and red only ever mean status.
- Read `docs/redesign/anti-slop.md` before adding visuals or copy.

## Tokens

Use a Tailwind class, not a hex value. Each follows the theme.

| Class | Use |
|---|---|
| `bg-canvas`, `bg-surface`, `bg-surface-2`, `bg-surface-3` | Page, card, quiet panel, track or selected fill |
| `border-line`, `border-line-strong` | Hairlines, stronger edges |
| `text-fg`, `text-fg-2`, `text-fg-3` | Body, supporting, hints |
| `bg-accent`, `text-accent-text`, `bg-accent-soft` | Primary action (`text-accent-fg` on it), accent text, soft fill |
| `bg-inverse` + `text-inverse-fg` | High-contrast chips. Never pair `bg-inverse` with `text-white` |
| `text-ok`, `text-warn`, `text-bad` (+ `-soft`) | Status only |
| `shadow-pop` | Menus and dialogs |

Themes: dark (default) and light, chosen in the account menu (`utils/theme.js`, stored as `ws_theme`).

Radius: cards 10px (`rounded-2xl`), controls 7 to 8px (`rounded-xl`), badges 5px (`rounded-md`). Font: Lexend.

## Components

| Need | Use |
|---|---|
| Page title | `components/PageHeader.jsx` (title, one plain sentence, actions) |
| Progress | `components/okr/ProgressBar.jsx` (`value`, `elapsed`, `health`) |
| Goals on one time axis | `components/okr/PaceBoard.jsx` |
| A person or company | `components/ui/Avatar.jsx` |
| Switching views or filters | `components/ui/Segmented.jsx` |
| A number with a label | `components/ui/Stat.jsx` |
| Cards, buttons, badges, inputs | `ws-card`, `ws-btn-primary` / `-secondary` / `-dark` / `-danger` (destructive confirmations only), `ws-badge` + colour, `ws-input` |
| Loading | `components/Brand.jsx` (`Loader`, `Spinner`), `skeleton-shimmer` |
| Icons | `components/Icons.jsx` for navigation; `lucide-react` elsewhere until redrawn |
| Dialogs and side panels | `components/Modal.jsx` |
| A page edited once in a while | `components/settings/SettingsLayout.jsx` (section list, rows of label and control) |

## Phones and tablets (below 1024px)

- **Say what is going on first.** List screens open with `components/phone/Overview.jsx`: one sentence, then the whole list as one bar with a count per part. Pressing a part filters the list. My work splits by stage, Goals by health, Projects by pace (`utils/project.js`), Members by who is in, Departments by who has one, Reviews by how long work has waited (`utils/review.js`). Reports separates what is true now from what happened in the chosen period.
- No boxed cards here either: flat, full-width rows and hairlines.
- Wide tables get a phone shape. Attendance is a month calendar with the chosen day's people under it (`components/phone/PhoneAttendance.jsx`).
- A row shows information and one action. Rarer actions, such as a member's role, open in a sheet.
- Toolbars wrap; nothing is cut off at the screen edge.
- Chat has its own header, so the app's top bar is hidden there. Goal and project screens slide in. Toasts appear at the top centre.

## Page shapes

Pick by what the person is doing.

| Doing | Shape | Used by |
|---|---|---|
| Choosing one thing and acting on it | List on the left, the chosen item on the right | Departments, Reviews, Chat |
| Deciding what is waiting | Waiting items first, then the record | Leave, Home |
| Comparing people over days | A month sheet: people down, days across, "today" marked in deep red | Attendance |
| Reading what happened | One narrow column grouped by day | Notifications, Invitations |
| Changing settings | Settings layout | Profile, Company profile, Verification |

Say only what the account is allowed to see. Employees receive their own attendance only, so their screens never call a colleague "not marked".

## Navigation

The menu follows the work, and each thing has one place:

- **Home**: what needs you today
- **Plan**: Goals, Reports
- **Work**: My work, Projects, Reviews (owners, admins, managers)
- **Team**: People, Time, Chat
- Bottom: Inbox, Settings, your account

Without a company only Home and Inbox are shown. Screens that belong together share tabs (`utils/sections.js`).

## Words

The user reads **goal** and **key result**. "Objective" stays in code and the database only.

## Motion rules

1. Motion shows a change: a bar filling, "today" landing on it, a list arriving, a highlight sliding.
2. Under 350 ms. Only the loader loops.
3. No bounce, glow, confetti or hover lift.
4. `prefers-reduced-motion: reduce` turns animation off.

## Accessibility baseline

- Every interactive element shows a focus ring for keyboard users.
- Pinch zoom is allowed. On touch screens fields use 16px text so the browser does not zoom on focus.
- Status is written in words as well as colour.
- Not yet checked: contrast of every pair, screen readers. See `docs/phase-4-audit-findings.md`, F5 to F8.
