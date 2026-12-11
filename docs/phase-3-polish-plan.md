# Phase 3, stage P3-5: polish and docs, plan

Status: APPROVED. P3-5a BUILT (see "P3-5a outcome" at the end); P3-5b not started. Everything below was checked against `main` at commit 40cd6d7 (P3-1 to P3-4 merged).

## What the earlier plan promised for P3-5

`docs/phase-3-plan.md` lists P3-5 as "optional display links to projects and tasks, polish, docs", and decision D15 asked for notifications about overdue check-ins. Looking at what exists now, those items differ a lot in cost and value, so I recommend splitting them.

## Items, with a recommendation for each

| # | Item | Cost and risk | Recommendation |
|---|---|---|---|
| 1 | **Discoverability:** an OKR step in the onboarding tour (`TourGuide/steps.js`, needs a `tour-okrs` class on the sidebar item) and an entry in the command palette (`CommandPalette.jsx`) | Client only, a few lines each, no risk | **Do** |
| 2 | **Dashboard card "OKRs":** for the active cycle, the user's own objectives with progress and health, plus a company-wide count by health (on track, at risk, off track) and a link to `/okrs` | Client only, uses the existing `/me` and `/objectives` routes; no server or database change. The dashboard is a large file, so the card goes in as a separate component with its own loading and error state | **Do** |
| 3 | **Stale check-in indicator** (replaces D15's "overdue notification" for now): on a key result and on the "My OKRs" list, show "Last check-in 18 days ago" and a "Needs update" badge when an active-cycle key result has had no check-in for N days | Small server change: return `last_checkin_at` per key result (one grouped query, no migration, no new table). Client badge. No scheduler needed | **Do**, after you pick N (see decisions) |
| 4 | **Overdue check-in notifications** (the rest of D15) | Needs something that runs on a schedule. This project has no scheduler: Render runs one web process. Options: a scheduled GitHub Actions workflow that calls a secret-protected server endpoint; a paid Render cron job; or generating reminders lazily when someone opens `/okrs` (creates duplicates and races, I advise against it). All three add a secret or a cost and a way to fail silently | **Defer.** Item 3 gives the same information at no operational cost. Revisit when people actually miss check-ins |
| 5 | **Display links from key results to projects and tasks** (D9) | Needs a new table (migration 15, `key_result_links`), so: backup, rehearsal, your "apply 15", then API routes, permissions, UI, live test additions. It is display only by design, which makes the value modest and invites the question "why doesn't completing this task move the key result?" | **Defer** to an optional stage P3-6, only if you want it after using the screens for a while |
| 6 | **Documentation:** a short user guide (`docs/okr-user-guide.md`: cycles, levels, key result types, how progress and health are computed, who can do what, closed cycles and archiving), mark Phase 3 status in `docs/phase-3-plan.md` | Docs only | **Do** |
| 7 | **Verification gaps I reported after P3-4:** drive the Manager role in the browser, a keyboard-only pass over the main flows, and trigger a real health change from the UI to confirm the notification and its link end to end | Uses throwaway `P0 UI TEST` accounts again (deleted afterwards, baseline counts checked); needs your OK because it briefly writes test rows to the live project | **Do**, and fix what it finds |
| 8 | Replace the browser's native `confirm()` dialogs (archive, delete, close cycle) with the app's own modal | Client only, but the same pattern exists elsewhere in the app | **Defer to Phase 4** so the whole app is changed consistently |

## Stages

| Stage | Content | Needs your approval for |
|---|---|---|
| P3-5a | Items 1, 2, 3: tour step, command palette, dashboard card, stale indicator (server returns `last_checkin_at`; unit test for the new field and extension of live test O-checks) | merge |
| P3-5b | Items 6 and 7: user guide, status updates, browser pass with the Manager role and keyboard, fixes | the test accounts, then merge |

One branch and one PR per stage, as before. No database migration in either stage.

## Decisions I need from you

1. **Stale threshold N.** My recommendation is 14 days (a common OKR cadence is a weekly or fortnightly check-in; 14 avoids nagging). It would be one constant in `utils/okr.js` on the client and one on the server if you later add reminders. Is 14 right, or do you want 7?
2. **Overdue notifications and key-result links.** Confirm they are deferred (items 4 and 5), as recommended.
3. **Open assumptions from P3-3**, still unconfirmed and still in effect: "department manager" means `departments.manager_id` or a MANAGER in that department; new objectives default to DRAFT and archived objectives are read-only; OFF_TRACK also notifies the objective's owner; health margins are 10 and 25 points. Say if any should change; each is a small edit.

## Risks and notes

- The dashboard card must not slow the dashboard: it loads independently and shows its own skeleton, and a failure shows an inline message without breaking the rest of the page.
- `last_checkin_at` is computed per request from `okr_checkins`; at the expected row counts this is cheap, and `okr_checkins` already has an index on `(key_result_id, created_at desc)` (migration 14), which suits a latest-check-in-per-key-result lookup.
- The client still has no test runner. P3-5a is checked by lint, build and a browser pass; adding a runner is a separate decision.

## Next step

Approve this plan (and answer decision 1), or change any item. Then P3-5a starts on branch `phase-3-okr-polish`.

## P3-5a outcome

Built on branch `phase-3-okr-polish`: tour step and command palette entry for OKRs, a dashboard "OKRs" card (company health counts, my active objectives, count of my key results that need an update), and the stale indicator ("Last check-in N days ago", "Needs update" after 14 days) on objective detail and My OKRs. The server returns `last_checkin_at` per key result in `GET /objectives/:id` and `GET /me`.

One deviation from the plan above: it said "one grouped query". The data layer cannot group, so the server runs one indexed lookup per key result in small parallel batches (at most 10 key results per objective).

A key result needs an update only when it is open work in a live objective: cycle active, objective active (not draft or archived), progress below 100%, and the last check-in (or its creation, if it has none) 14 or more days ago.

Checked: `npm test` 60/60; full live test 49/49 with three new assertions on `last_checkin_at` (detail, no check-ins, `/me`); lint (no findings in the new code) and build; browser pass with throwaway accounts (removed afterwards, baseline confirmed): dashboard card as Owner and Employee, tour step and highlight, command palette navigation, stale and fresh and never-checked states, the badge clearing after a check-in, mobile width without overflow. Not re-verified in the browser: the dashboard card's grammar fix for "1 of your key results needs an update" (no stale key result was left to show it), and the Manager role (P3-5b).
