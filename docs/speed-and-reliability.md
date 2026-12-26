# Speed and reliability

How the app stays fast and what happens when something is down. Read this before changing how screens load.

## A screen opens with what it had

1. `useLoad` (and `openHome` for Home) asks `services/memory.js` first. It keeps the last answer of each request for 30 minutes, in this tab only, for the signed-in person.
2. On a phone that was closed, `services/savedData.js` answers from the copy on the device, up to 3 days old.
3. Either way the same requests go to the server right after, and the screen changes to the current data.

Rules:

- Only a screen that is opening may be answered from memory. Every later request goes to the server.
- A change this person makes in a company empties what is kept of that company.
- A form that would save old values back must load with `{ noSaved: true }`, as Company profile does.
- `config.question` is a function on purpose. axios copies plain objects, so a mark set on one would be lost and the screen would never ask again.
- Signing out empties both.

The menu's screens are listed in `pages/main.js` and their code is fetched when the browser is idle. If a release removed a file an open app still wants, `main.jsx` reloads the page once. `vercel.json` lets browsers keep `/assets/*` for a year, because every file name changes with its content, and answers 404 for a missing one.

## The website is a page of its own

"/" is `client/index.html`; every other address is the app, `client/app.html` (`vercel.json`, and the same in `vite.config.js` for development). The website is plain HTML with `src/website/site.css` and `site.js`, both written into the page at build time, so the words and the design arrive in the first answer: about 45 KB for the page itself, against 513 KB when it was a screen of the app.

- The first screen (`.show`) stays in place while the page scrolls past it, about seven and a half screens long. Six cards let go, become one app, and then come forward one by one with their words. `startShow` in `site.js` works out where everything stands from the scroll position alone; it never moves the page by itself. Only `transform` and `opacity` change, so it stays smooth.
- Without the script or with calm motion there is no such scene: the same cards and words stand below each other.
- Under it is a working copy of the app: Reviews, My work, Chat, Time and Goals. It is markup from `parts.js` with a little script; nothing leaves the page. When those screens change in the app, change the copy too.
- "Also in the app" shows eleven features as small pictures (`more` in `parts.js`), drawn with HTML so they weigh almost nothing. Draw only what the app really does, for example an alert it really sends.
- The questions say what the app does today (who may create tasks, 90 days for a customer page, 30 days after closing). Change them together with the rules.
- The red cloth is a picture (`cloth.webp`). On a device that is quick enough, WebGL draws the same cloth moving over it, thirty times a second and only while it is in view. It stops by itself when pictures come late, and never starts with calm motion or data saving.
- `src/website/parts.js` draws the logo, the six parts, the copy of the app, the lists and the questions into the comments of `index.html`. It runs at build time only.
- A line at the top sends someone who is signed in, or coming back from Google, to the app. Google returns to "/", so keep that line.
- Its fonts are the `-site` files, cut to plain letters. A new sign (a rupee, an accent) has to be added to them first.
- The app is fetched when someone points at or touches a link to it.
- The service worker keeps `app.html`. Without a connection "/" opens the app.
- Links from the app to "/" are ordinary links, not router links.

Lighthouse, 26 December 2026, test machine: phone 99, computer 100; largest content 2.0 s and 0.5 s, nothing jumps.

## The server

- **Who is asking**: `utils/signed-in.js` remembers a checked token for 20 seconds. `forgetUser` drops it at once when an account changes.
- **Outage is not refusal**: when the sign-in service or database cannot be reached the answer is 503, never 401 or 403, so nobody is signed out by a short outage. The client tries again.
- **Limits**: 300 requests a minute for each person and 3000 for each address, so an office behind one address does not block itself.
- **Long lists**: the database returns at most 1000 rows at a time. Use `allRows` from `utils/rows.js` for anything that is counted or added up.
- **Preflight**: browsers may remember the CORS answer for 2 hours, which saves a trip before each request.
- **Notices** go through `tell` in `utils/notify.js`: it saves them, sends them live and to phones.

## Days

A working day is the calendar day in India, on the server (`clock()` in `utils/clock.js`) and in the app (`workToday()` in `utils/days.js`). Attendance, reports and due dates all use it. Do not use the UTC date of `toISOString()`.

## Sent back work

`sent_back: { reason, by, at }` comes with a task from its newest `task_rejections` row while the work is being redone. A customer who says it is not fixed writes the same kind of row. `SentBack.jsx` shows it on Home and on the task; `TaskNotes.jsx` is the conversation under a task, and a note tells the person who does the task and the one who made it.

## Many tasks

My work and Home ask for `GET /tasks?finished=recent`: all open work, and what was finished in the last 30 days. The answer's `older` says how many finished tasks were left out, and My work can load them. With 3000 tasks this went from 7.3 MB and 1.7 s to 2.5 MB and 0.4 s on the test machine. `DoneRows.jsx` draws finished work 50 rows at a time.

A step that is ticked or a task that is moved shows at once and is put back if the server refuses.

## The first opening

Measured on a slowed-down phone (4x slower processor, 1.6 Mbit, 150 ms): something on screen after about 1.1 s (was 2.0),
Home usable after about 2.7 s (was 3.2).

- `index.html` draws the logo itself, in the saved theme, before the app has arrived. It must stay the same picture as
  `Loader` in `components/Brand.jsx`.
- `vite.config.js` adds two things to the page: the files of the first screen of each address (`first-screen`, one line per
  address in `FIRST`), and an early connection to our server (`early-connection`).
- A screen is made with `screen()` from `utils/screens.jsx`, not `lazy()`. One that was fetched ahead opens at once, without
  its loading picture.
- The fonts are our own files in `src/assets/fonts`, cut to the weights 400 to 600 (Newsreader 400 to 500, sizes from 28 px) and to
  Latin letters. Other weights or a small serif need new files. Phones keep them for use without a connection.
- `lib/supabase.js` holds only Supabase's sign-in client. Data goes through our own server.
