# WorkSphere design system

Short on purpose. The source of truth is `client/src/index.css`. If this page and that file disagree, the file wins; fix this page.

## Direction

WorkSphere is about **progress against time**, and the interface is built around showing it.

- **The pace bar** is the signature: a bar (how much is done) with a marker (today, the share of time that has passed). Goals, key results, projects and the top bar all use it. A bar that reaches the mark is keeping pace.
- **The threads** are the brand's second sign. Home opens with today as a bundle of threads (`components/home/DayStrand.jsx`): loose for what is still open, straight for what is done. Empty screens show a small drawing finished by one red thread (`components/ui/Scene.jsx`), and a success message carries a thread that ties itself into a tick (`components/ui/ThreadCheck.jsx`). Their colours are `--ws-strand-a` to `-d`, for threads only.
- Flat neutral surfaces, hairline borders, tight corners taken from the angular logo mark.
- One accent, deep red, for the brand and the main button. **Bright red only ever means late or wrong**, so it stands out. What is chosen and "today" are in ink (`fg`). Ordinary progress and stages are neutral, delete buttons are outlined, and slow, soft aurora curtains (red, amber, rose, violet, teal) (`components/Aurora.jsx`) drift behind the app; they hold still for reduced motion, and people can turn them and the see-through panels off (account menu, or Profile, Appearance). Green, amber and red only ever mean status.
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

Radius: badges 6px (`rounded-md`), controls 8px and 10px on phones (`rounded-lg`), menus and dialogs 12px (`rounded-2xl`).

Text: Lexend in six sizes, 12, 13, 14, 16, 24, 36 (phones 12, 13, 15, 17, 22, 34). No sizes in brackets in the app.

## Components

| Need | Use |
|---|---|
| Page title | `components/PageHeader.jsx` (title, one plain sentence, actions). Every page has one large title at the left edge |
| Screens that belong together | `utils/sections.js`: one title, the name in the menu, with underlined tabs. Underlined tabs go to another screen |
| Progress | `components/okr/ProgressBar.jsx` (`value`, `elapsed`, `health`) |
| Goals on one time axis | `components/okr/PaceBoard.jsx` |
| A person or company | `components/ui/Avatar.jsx` |
| The parts of one page | `components/PageTabs.jsx`, the same switch as below, with `hooks/useView.js` (kept in the address as `?show=`) |
| Switching views or filters | `components/ui/Segmented.jsx` |
| What is not done every day | `components/ui/MoreMenu.jsx`, the "⋯" beside a title (`more` of `PageHeader`) or at the end of a row: edit, archive, delete, export. A panel on computers, a sheet on phones |
| Lists and dates in forms | An ordinary `<select>` or `<input type="date">`. On computers `components/ui/FieldPickers.jsx` opens our own list or calendar for every one of them; phones keep their wheels |
| Undo | `utils/undo.jsx`, instead of asking first, for what can be put back completely (a move, an archived goal, someone taken off a project or department). What cannot asks with `useConfirm` |
| First visit | No company yet: `CreateCompany` with `first` is the first screen (`CompanyGate.jsx`). Nobody else and no task yet: Home shows only `SetupSteps` (`fresh` in `HomeScreen.jsx`). The tour (`TourGuide/`, phones `phone/Welcome.jsx`) starts by itself for someone who joins; the owner opens it with "Show me around" |
| Website pictures | `client/public/site`: the café before, after and open (made pictures), the red cloth, and real screens of the app with a made-up company, Nila Studio, in light. Retake the screens when they change: computer with an 1100 wide copy, phone as `m-`. `og.jpg` is the first screen |
| Home | `components/home/HomeScreen.jsx`, the same blocks on every screen: one column on phones, two on computers |
| What opens from a list | `components/ui/SidePanel.jsx`: from 1280px beside the list, which stays usable; narrower, a sheet. `hooks/useBeside.js` keeps it in the address |
| Narrowing a list | `components/ui/Filters.jsx`: one button. What is chosen takes the place of its name |
| A number with a label | `components/ui/Stat.jsx` |
| Cards, buttons, badges, inputs | `ws-card`, `ws-btn-primary` / `-secondary` / `-dark` / `-danger` (destructive confirmations only), `ws-badge` + colour, `ws-input` |
| Nothing here yet | `components/EmptyState.jsx` with a `scene`. `small` inside a section. Add a drawing to `Scene.jsx`: one grey outline, one red thread |
| Counts per day, week or month | `components/report/WorkChart.jsx`: the same numbers as bars, a line that adds up, a calendar or a list. The person chooses and the device remembers. Touching a day puts its numbers in place of the total, so there is no floating box. A line only ever adds up: nothing happens between two days |
| A report's answer | `components/report/Headline.jsx`: one sentence that answers the question, then the numbers behind it. Whatever needs attention comes first in the list under it |
| Rows to compare | `components/ui/PartBar.jsx`, parts of one bar. A choice of chart is remembered with `hooks/useChoice.js` |
| Parts of a whole, or one goal | `components/ui/Ring.jsx`, with the number in the middle and a line for today |
| Loading | `components/Brand.jsx` (`Loader`, `Spinner`), `skeleton-shimmer` |
| Icons | `components/Icons.jsx` for navigation: one smooth open line and one short "thread" that finishes it, like the logo's G. The thread is red only on the open tab. `lucide-react` elsewhere, drawn at the same weight (`.lucide` in `index.css`) |
| Notifications | `components/NoticeRow.jsx`: the picture of who did it with a small mark for the kind, one sentence, how long ago, and the photo of finished work. The company's picture when nobody did it. A new type gets its mark and its category in `utils/noticeKinds.js`, a message that starts with the person's name, and `actor_id` in `tell()` |
| Dialogs and side panels | `components/Modal.jsx` |
| A page edited once in a while | `components/settings/SettingsLayout.jsx` (one section open at a time; on a phone a list comes first and opens one; rows of label and control) |

## Phones and tablets (below 1024px)

- **Say what is going on first.** List screens open with `components/phone/Overview.jsx`: one sentence, then the whole list as one bar with a count per part. Pressing a part filters the list. My work splits by stage, Goals by health, Projects by pace (`utils/project.js`), Members by who is in, Departments by who has one, Reviews by how long work has waited (`utils/review.js`). Projects and Goals leave the sentence out, because it would only repeat the counts. Reports separates what is true now from what happened in the chosen period.
- **At most one row of controls above the content** (section tabs not counted). The rest is behind Filter or "⋯", and a chart's own switch stands under the chart.
- **One question per screen.** A page with more than one kind of thing shows one part at a time (`PageTabs`), instead of stacking sections. A group without anything in it is left out, and a page has at most one empty drawing. Reports, Leave, a project and a goal do this on computers too; Today and Weekly summary show all parts there, because they fit.
- **Home answers "what needs me today?"** Your day, what is stuck, what to do, then the team, and goals or projects one at a time. Late work of the team is one line in Do next for whoever runs it.
- **Numbers are in the text font**, bold when they matter. The serif is for page titles only, and there is no typewriter font in the app.
- **A goal is measured when it is made** (`MeasureFields.jsx`). Its name fills in the amount (`utils/measure.js`), and measuring can wait, but the form asks.
- **Say a name once.** The section's title is large, the open tab says which screen, and the screen does not repeat it.
- No boxed cards here either: flat, full-width rows and hairlines.
- On a manager's Home the team is a row of faces, who is in first, with a ring for present or on leave.
- A choice that staff make in a hurry has a picture beside its words (`StuckSheet.jsx`).
- On Home (`components/home/HomeScreen.jsx`) a row says each thing once: a name, the pace bar, one line on how that is going. The Projects page uses the same row (`components/phone/ProgressRow.jsx`) with the people added. Description, budget and task counts are on the project's own page.
- Wide tables get a phone shape. Attendance is a month calendar with the chosen day's people under it (`components/phone/PhoneAttendance.jsx`).
- A row shows information and one action. Rarer actions, such as a member's role, open in a sheet.
- Toolbars wrap; nothing is cut off at the screen edge.
- The company you are in is always at the top left of a tab screen, and opens the list of your companies (`components/phone/CompanySwitcher.jsx`). A screen that is not one of this person's tabs has a back button instead (`hooks/usePhoneTabs.js`).
- The tab bar is icons only; each has its name for screen readers. Menu is a grid of places (icon, small name), then plain words without icons for things opened now and then.
- Work that waits is counted where people look for it: a dot on Menu, a number on Reviews and Inbox.
- **Gestures repeat what a button already does.** Swiping a row right runs its one action (`components/phone/SwipeRow.jsx`), dragging a sheet's header down closes it (`Modal.jsx`), pulling a page down loads it again (`PullToRefresh.jsx`). A swipe that approves work asks first. Swipes that start at the screen edge belong to the phone.
- Marking a task done offers Undo for six seconds. It restores the stage and the steps that were open.
- Forms ask for the essentials first; the rest sits under "More details". Leaving a page with unsaved typing asks first (`hooks/useUnsaved.js`), and so does closing a sheet.
- Chat: messages are bubbles, mine on the right in `bg-mine` (the deep red, the one place it colours content) and others on the left in `bg-theirs`, with the time inside. `.ws-mine-ink` turns everything inside my bubble light, so cards, links and ticks need no colours of their own. Bubbles have 20px corners; messages of one person in a row have small corners between them, one picture beside the last, and one time when it is the same minute. A photo without words fills its bubble.
- Chat bars: the header and the message field lie over the conversation in `.ws-glass`. `RealtimeChat.jsx` measures them into `--chat-top` and `--chat-bottom`, and `Thread.jsx` keeps that much room, so nothing stays hidden behind them. The glass turns solid when effects are off, when the phone asks for less transparency, and where blur is not supported. People have round pictures, chats of many square ones. Computers show the same list of conversations beside the open one.
- Chat opens on the list of conversations. The open one is in the address (`/chat?chat=<id>`), so the phone's back button returns to the list.
- New people see three short steps once (`Welcome.jsx`).
- Chat has its own header, so the app's top bar is hidden there. Goal and project screens slide in. Toasts appear at the top centre.

## Loading and staying current

- One placeholder per screen, shaped like that screen, for both its code and its data (`RouteSkeleton`; add new screens to `ROUTES` in `SkeletonLoader.jsx`).
- Screens load with `hooks/useLoad.js`. A first load that fails shows `LoadFailed` with Try again, **never an empty list**. Later refreshes keep the current data on screen. A screen that was open before shows what it had at once (`docs/speed-and-reliability.md`).
- Every successful change to a company makes the server send `company_changed` with the area only, no data (`server/utils/live.js`). `LiveProvider` passes it on and screens name the areas they show: `useLoad(load, ['tasks'])` or `useLive`. Screens that are forms (Company profile, Profile) do not refresh by themselves, so typing is never lost.
- Phones keep a copy of what was last loaded (`services/savedData.js`), one store per person, removed at sign-out. It is shown when there is no connection or the server is slow to answer, always with a notice saying when it was saved, and replaced as soon as the server answers. Requests that fill a form pass `{ noSaved: true }`, so old values are never offered for saving. Changes always need a connection. Equal requests share one answer (`services/shareRequests.js`): one runs and one waits, so a sleeping server does not collect a queue.
- `src/sw.js` keeps the app's own files on the phone and shows phone alerts. Setting up alerts: `docs/phone-alerts.md`.
- Switching company remounts the screen, so nothing from the last company stays or arrives late. Switch through `hooks/useSwitchCompany.js`.

## Page shapes

Pick by what the person is doing.

| Doing | Shape | Used by |
|---|---|---|
| Choosing one thing and acting on it | List on the left, the chosen item on the right | Departments, Reviews, Chat |
| Deciding what is waiting | Waiting items first, then the record | Leave, Home |
| Comparing people over days | A month sheet: people down, days across, a line for "today" | Attendance |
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

A company on the Simple level sees fewer (docs/company-levels.md). Without a company only Home and Inbox are shown. Screens that belong together share tabs (`utils/sections.js`).

## Words

The user reads **goal** and **key result**. "Objective" stays in code and the database only.

## Motion rules

1. Motion shows a change: a bar filling, "today" landing on it, a list arriving, a highlight sliding.
2. Under 350 ms. Only the loader loops. Threads take longer because they are the picture, not a delay: up to a second in a drawing, 2.6 seconds on Home, then they rest.
3. No bounce, glow, confetti or hover lift.
4. `prefers-reduced-motion: reduce` turns animation off.

## Accessibility baseline

- Every interactive element shows a focus ring for keyboard users.
- Pinch zoom is allowed. On touch screens fields use 16px text so the browser does not zoom on focus.
- Status is written in words as well as colour.
- Not yet checked: contrast of every pair, screen readers. See `docs/phase-4-audit-findings.md`, F5 to F8.

## Privacy and terms

`client/src/pages/LegalPage.jsx` says in plain words what the app keeps and who sees it. When a change makes one of its
lines untrue (a new service, a new kind of data, deleting an account), change the line and its date in the same pull
request. It has no contact address yet, and a lawyer has not read it.
