# Phase 2: hardening for the first real customer

Status: IN PROGRESS (2026-12-11). Decisions D1 to D6 were approved as recommended. **Done and merged:** P2-0 dependencies (PR #10), P2-1 server hardening (PR #11), P2-4 foreign-key indexes (PR #14, migration 12), P2-5 CI (PR #13), P2-6 auth and email checklist (PR #15, `docs/phase-2-auth-email.md`). **P2-2 staging is dropped**: the free plan allows no second project, and the rolled-back rehearsal plus the live test cover most of its purpose. **P2-3** is replaced by the scripts and procedure in `docs/backup-and-restore.md` (restore into a real project is untested). The sections below are the plan as drafted.
Facts below were read from the live project (read-only), the repo on `main` and `npm audit`. Items marked
**Assumption** or **Not verified** could not be checked from here.

Goal: after Phase 2 a real company can put real data in WorkSphere without a bad day turning into a lost
company. Phases 0 and 1 made the data and permissions correct. Phase 2 makes the system recoverable,
observable and maintainable. It adds no product features.

## 1. What is weak today (verified)

| # | Finding | Evidence |
|---|---|---|
| H1 | **Known vulnerable dependencies.** Server: 12 (1 critical, 6 high, 5 moderate). Client: 7 high. The critical one is `proxy-addr` (transitive, through Express). Highs include `body-parser`, `ws` / `engine.io` / `socket.io-adapter` (transitive), `axios`, `react-router-dom` and `socket.io-client` (direct, client). | `npm audit --omit=dev` in `server/` and `client/` |
| H2 | **Dead code carries vulnerable packages.** `cloudinary`, `nodemailer`, `pg` and `mysql2` are listed in `server/package.json` but nothing requires them. `sequelize` is required only by `server/models/*` and `server/config/db.js`, which nothing else imports (a leftover MySQL/Sequelize layer from before the Supabase move). `cloudinary` and `nodemailer` both appear in the audit as high. | `grep` for `require(...)` across `server/` and `client/src` |
| H3 | **There is no staging environment and no CI.** One Supabase project serves everything; every schema change so far was rehearsed on a transaction that rolls back, which works but cannot catch problems that need real data volume or a restore. The repo has no `.github/workflows`. The two checks shown on PRs are not GitHub Actions; **Assumption:** they are the Vercel and Render integrations, not tests. | repo root listing; `get_status` on PR #6 |
| H4 | **Backups are manual.** The only backups are the ones I took by hand (2026-12-10 and 2026-12-11, outside OneDrive). **Not verified:** the Supabase plan, so whether the project has daily backups or point-in-time recovery. That is visible only in the dashboard. | `C:\WorkSphereBackups`; dashboard not readable from here |
| H5 | **Thin request hardening.** `express.json()` has no size limit; rate limits exist only on login and a lookup route; no general API limiter; Helmet's CSP is off (fine for a JSON API, but the Vercel-served client sets no security headers either, see `vercel.json`); logging is `morgan('dev')` to stdout with no request id; no error tracking; `/api/health` only says "ok" and never touches the database; the hourly attendance auto-close runs in-process, so a second server instance would run it twice. | `server/src/server.js`, `vercel.json` |
| H6 | **No startup validation of environment variables.** A missing key surfaces at the first request that needs it. | `server/config/supabase.js` reads `process.env` directly |
| H7 | **Advisor warnings, 2 security and 38 performance notes.** Security: `search_users` is `SECURITY DEFINER` and executable by signed-in users (intentional, documented in Phase 0); leaked-password protection is off (dashboard switch, yours). Performance (INFO): 27 foreign keys have no covering index, 11 indexes show as unused. | `get_advisors` |
| H8 | **Email is unexplained.** No code sends email (`nodemailer` is unused). Supabase Auth sends its own mail through its built-in sender, which is heavily rate-limited and not meant for production. **Not verified:** how password reset and signup confirmation behave today. | `grep` for `sendMail`; dashboard not readable |
| H9 | **Avatars and logos are still in public buckets** (decision B13 deferred this to Phase 2). 3 avatars and 6 logos today. | `storage.buckets` |
| H10 | **No UI or end-to-end tests.** The client has `dev`, `build`, `lint` (oxlint) and `preview`, and no test script. The server has 20 unit tests and the live API test. | `client/package.json` |

## 2. Decisions needed from you

| # | Question | Options | My recommendation |
|---|---|---|---|
| D1 | Delete the dead Sequelize layer (`server/models/`, `server/config/db.js`) and the unused packages (`sequelize`, `mysql2`, `pg`, `cloudinary`, `nodemailer`)? | Delete / keep | **Delete.** It is unreachable, it only adds vulnerable packages, and Git history keeps it. I will show the exact file list first. This is a deletion, so it needs your explicit yes. |
| D2 | How do we get a staging environment? | A second Supabase project (free tier, a separate set of keys); Supabase branching (paid); none | **A second Supabase project.** It also lets us prove that `supabase/baseline_after_phase1.sql` really rebuilds a working database, which nobody has tested yet. You create it and put the keys into `.env`; I never see them. |
| D3 | Avatars and logos: stay public, or move to the private bucket with signed URLs? | Public with checks / private | **Stay public**, with checks: no bucket listing for clients, unguessable paths (already user id + timestamp), type and size limits (already in place). They are meant to be shown, and signed URLs would break caching and every place a logo is embedded. Revisit only if a customer needs it. |
| D4 | CI scope. | Unit tests + client build + lint + audit gate on every PR / also the live test | **Unit tests, client build, lint and an audit gate that fails on new critical issues.** The live test creates and deletes data in the real project, so it stays manual until staging exists, then moves to staging. |
| D5 | Error tracking and logging. | Structured logs only / Sentry free tier / both | **Structured JSON logs with a request id first.** Add a hosted error tracker only when you have a paying customer, to avoid another account and another place employee data could end up. |
| D6 | Which of the 27 unindexed foreign keys get an index? | All / those on cascade and join paths / none | **Only those on cascade and join paths** (roughly the `company_id` and `user_id` columns on `leaves`, `invitations`, `departments`, `notifications`, `activity_logs`, plus the two composite keys on `tasks` and `subtasks`). With 18 tasks every index looks unused, so I will not drop any index yet. |

## 3. Proposed stages

Same rules as Phases 0 and 1: one branch per stage, small commits, schema changes as numbered migration
files with a rollback-only rehearsal, I apply a migration only after you name it, nothing destructive
without its own approval, and backups refreshed before the first schema change.

| Stage | Content | Risk | Rollback |
|---|---|---|---|
| **P2-0 dependencies** (code only) | Remove the dead packages and the Sequelize layer (D1). Update the vulnerable packages that have a compatible fix (Express and its transitive `proxy-addr`, `body-parser`, `ws`; client `axios`, `react-router-dom`, `socket.io-client`). `npm audit` suggests some "fixes" that are downgrades or major jumps, so I update by named version after reading the changelogs, not with `--force`. Build the client; run the unit tests and the live test. | Medium: `socket.io` and `react-router` majors can change behaviour | revert the PR |
| **P2-1 server hardening** (code only) | `express.json` size limit; a general per-IP API limiter plus tighter per-user limits on uploads and chat; fail-fast environment validation at startup; structured logs with a request id and the existing redaction; `/api/health` split into liveness and readiness (readiness pings Supabase); graceful shutdown; security headers for the Vercel client (`vercel.json`). The attendance auto-close gets a guard so two instances cannot both run it. | Low to medium | revert the PR |
| **P2-2 staging** | You create the second Supabase project (D2). I rebuild it from `baseline_after_phase1.sql` and the `supabase/migrations`, fix whatever does not replay, and point a Render preview and a Vercel preview at it. The live test then runs against staging by default. | Low for production (separate project); the work is in making the replay clean | delete the staging project |
| **P2-3 backups and restore** | Promote the backup script into `server/scripts/` (read-only selects, no keys in the output) with a documented schedule; a written restore runbook; one real restore drill into staging, timed. Record the dashboard backup setting once you have checked it (H4). | Low | n/a |
| **P2-4 database hygiene** (migration 12) | Indexes for the foreign keys chosen in D6, created in one transaction with a rehearsal. No dropped indexes. Checks that no client role can list `storage.objects` in the avatar and logo buckets (D3). | Low (tiny tables) | drop the indexes |
| **P2-5 CI** | GitHub Actions on every PR: server unit tests, client build, oxlint, audit gate (D4). | Low | delete the workflow file |
| **P2-6 auth and email checklist** (mostly yours) | Turn on leaked-password protection; confirm Site URL and redirect URLs; decide on a production email sender (custom SMTP) and test signup and password reset end to end on staging; review session lifetimes. I write the checklist and verify what the API can show. | Low | n/a |

Suggested order: P2-0, P2-1, P2-2, P2-3, P2-4, P2-5, P2-6. P2-0 first because it removes known vulnerabilities
without touching data. P2-2 before P2-3 so the restore drill has somewhere to land.

## 4. Tests

- P2-0 and P2-1: `npm test` in `server/`, the client build and `oxlint`, then the full live test. New unit tests for the environment validation, the readiness endpoint and the size limit.
- P2-2: the live test against staging, and a row-count comparison between the baseline and the rebuilt database.
- P2-3: a restore drill with timings, then the live test against the restored copy.
- P2-4: the same rehearsal pattern as Phase 1 (migration, assertions and a verify script).
- Nothing in this plan is claimed to work until the matching check has actually run.

## 5. Risks and limits

- Dependency majors (`socket.io`, `react-router`) can break the realtime chat or routing. The live test covers sockets on the server side; the client is only covered by a build, not by clicking through it. I will list what you should click through before merging.
- A staging project is a second place that can hold personal data. It should hold test data only.
- Free-tier Supabase projects can pause when idle and have no backups you control. If H4 turns out to be the free plan, backups depend on the script and on you running it.
- The rate limiter's accuracy depends on `TRUST_PROXY` being right on Render (it was set to 1; **not verified** that it was saved).
- This phase does not add monitoring dashboards, alerting, load testing or a security review by a third party. For a first pilot with a few companies that is acceptable; before a larger launch it is not.

## 6. What I need from you

1. Answers to D1 to D6, or "go with your recommendations".
2. For P2-2: create the second Supabase project and fill in the staging `.env` yourself.
3. Tell me the Supabase plan, or look at Database > Backups in the dashboard and tell me what it shows (H4).
4. Turn on leaked-password protection in the Supabase dashboard (H7).
5. Confirm that Render deployed PRs #6 to #9 and that `TRUST_PROXY` and `NODE_ENV=production` are saved there.
