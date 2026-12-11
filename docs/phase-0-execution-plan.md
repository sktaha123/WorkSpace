# Phase 0 execution plan (single Supabase project)

**Status:** COMPLETE (2026-12-11). Executed stage by stage with the gates below; the final state is in [../supabase/baseline_after_phase1.sql](../supabase/baseline_after_phase1.sql). The text below is the plan as approved on 2026-12-10 and is kept for the record.

This document **replaces** sections 1.2 (dev project and `pg_dump`), 1.3 and 5 of [phase-0-plan.md](phase-0-plan.md). Business decisions, migration contents and code diffs there still stand.

---

## 1. What changed

| Before | Now |
|---|---|
| Separate `worksphere-dev` cloud project | **Removed.** Everything runs against the existing project `ugevfnvgrtxjpbmdylfs`. |
| `pg_dump` (needs the database password and PostgreSQL tools) | Read-only export queries in `supabase/ops/`. No password handling, nothing to install. |
| Test on dev, then apply to production | **Rehearse each migration inside a transaction that is rolled back**, then apply with the backup in hand. |
| Code and migrations in parallel | Code is written, reviewed and unit-tested **before any migration is applied**. |
| Migrations applied as a block | One migration per stage, each verified, each with stop conditions. |

Having only test data does not remove the need for backups. What would actually be lost:

- Schema objects that exist **only in the live database**, not in any repository file: `handle_new_user`, the `on_auth_user_created` trigger, three policies, and the `projects.due_date` column. Losing them means rebuilding by hand.
- 8 accounts, 4 companies, 18 tasks, 71 notifications and the working configuration you are building against.
- The exact grants, policies and function bodies that Phase 0 deliberately replaces. Without a saved copy, "roll back" would mean guessing.

Supabase platform backups cannot be assumed. On the free plan I believe none are downloadable, but I have **not verified** your plan (checklist item 6).

---

## 2. Findings about your environment (checked 2026-12-10)

| Item | Result |
|---|---|
| Git | Installed (2.56.1), reachable from your Terminal panel. Branch `main`, equal to `origin/main`. |
| Secrets in history | `server/.env` and `client/.env` were **never committed**. No key rotation is needed because of Git. |
| Untracked files | `.mcp.json`, `CLAUDE.md`, `docs/`, five migration files (plus the new `supabase/ops` and `supabase/rollback`). |
| Docker, Supabase CLI, `pg_dump` | Not installed. None is required for this plan. |
| My PowerShell tool | Still returns "Access denied". I work through your Terminal panel instead; in default mode you approve each command line. |
| Supabase connector | Tools are available again; `.mcp.json` keeps `read_only=true`. |

Optional: installing Docker Desktop would allow a full local Supabase stack for the application tests in stage F, and removes the need to test against the live project. It is a heavy install and not required.

---

## 3. Recovery strategy

### 3.1 What gets preserved, before any migration

| Artifact | Created by | Covers | Does not cover |
|---|---|---|---|
| `schema_before_phase0.sql` | `supabase/ops/export_schema.sql` | Tables, constraints, indexes, functions, triggers (including the one on `auth.users`), RLS flags, policies, table, column and function grants; comments for default privileges, buckets, publications, extensions and row counts | Identity or generated columns, sequences, views (none existed), dashboard settings |
| `data_before_phase0.json` | `supabase/ops/export_data.sql` | Every row of the 19 public tables | `aadhaar_number` and `national_id_link` (excluded on purpose); `auth.users`; storage files |
| Dashboard screenshots | You | Auth providers, SMTP, URL configuration, bucket settings, the Backups page | n/a |
| Git commit of all code | Me | Application code and migration files | The database |

Store them in **`C:\WorkSphereBackups\2026-12-10\`**, outside OneDrive (Desktop syncs to OneDrive, so a backup left in the project folder would be uploaded). The data file holds personal data (phone numbers, chat messages): delete it about two weeks after Phase 0 is verified.

### 3.2 Checks that the backup is usable

1. The schema file contains `handle_new_user`, `on_auth_user_created`, `search_users_global`, and the policy "Allow public username lookup".
2. The `-- rows` lines match the counts in `data_before_phase0.json`.
3. Both files open and are not empty or truncated.

### 3.3 Recovery paths

| Situation | Action |
|---|---|
| A migration fails midway | Nothing to do: each file is one transaction and rolls back automatically. |
| A migration succeeds but behaves wrongly | `supabase/rollback/undo_phase0.sql`, then the saved function, policy and grant sections (instructions in that file). |
| Rows lost or damaged | Selective restore from the data file (instructions in `export_data.sql`). |
| Application broken but database fine | Redeploy the previous commit. |
| After migration 04 or 05 | No automatic recovery (section 4). |

---

## 4. Migration review

| # | Depends on | Destructive or irreversible operations | Rollback limitation |
|---|---|---|---|
| 01 | Current schema only. Assumes the server uses the `service_role` key. | Revokes all client grants; **drops 37 policies**; changes default privileges globally for the role that creates future objects; adds a check constraint | Policies and grants return only from the saved export. Default privileges need manual re-application. Reverting reopens the critical holes. |
| 02 | 01 (`private` schema) | Replaces 4 functions; adds `chats.initiator_user_id`; new index | Function bodies return from the export. Dropping the column loses who started each direct chat. Usernames created meanwhile stay lowercased. |
| 03 | 01, 02 and the **new code deployed**; recheck preflight P2 | Drops `search_users_global`; removes the last `profiles` access; adds the Owner trigger; updates statuses of 3 invitations and 1 company | Old function and grants return from the export. Record the affected ids first to reverse the data changes. After this trigger exists, nobody (including the server) can demote an Owner. |
| 04 | 02, 03 and deployed code | **Irreversible:** nulls identity values (1 record), deletes legacy direct chats and their messages (2 chats) | No recovery of identity values (intended). Chats and messages only from the data export. **Separately gated.** |
| 05 | 04 | **Irreversible:** drops `aadhaar_number` and `national_id_link` | Columns can be re-added empty only. **Separately gated, independent of 04.** |

Gaps found in earlier files and fixed: the Owner trigger moved from 01 to 03; the reversible data changes moved into 03; 04 holds only deletions.

---

## 5. Stages

Every stage ends with verification. If a check fails, stop, report, and decide together before continuing.

| Stage | Work | Gate | Verification and stop conditions |
|---|---|---|---|
| A | Create branch `phase-0-security`. Implement and review the server and client changes. Run `npm run build` for the client, `node --check` on server files, and unit tests for the pure logic (roles, input escaping). **No database access.** | You approve this plan | Build passes; self-review against the checklist in the diffs; unit tests pass. Stop if the build breaks. |
| B | Preserve: run the two export queries (read-only), save the files, check them (3.2), screenshot dashboard settings, check the Backups page. | **G0:** approve running the two read-only exports | Section 3.2 checks pass. Stop if anything is missing. |
| C | Rehearse migrations 01 and 02: paste each file, replace its last `commit;` with my assertion block ending in `rollback;`. Assertions include role switches (as `anon` and `authenticated`), the guard triggers, a signup with a colliding username, and `accept_invitation` cases. Output is read before the rollback discards the changes. | **G1:** approve running the rehearsals | All assertions pass, nothing persists (re-check the policy count afterwards). If a script errors, the transaction aborts and rolls back. |
| D | Apply **01**. Then smoke-test the **old** application: signup, email login, username login, Google login, dashboard, tasks, chat. | **G2** | Policy count equals 4; V1/V2 show only the narrow `profiles` grants; smoke test passes. Failure: undo script, report. |
| E | Apply **02**. Test the triggers with a test signup; call the new functions through the application. | **G3** | Signup creates a profile with a unique username; `search_users` works; old features still work. |
| F | Run the **new** code locally against the live project with test accounts and run tests T1-T21. Fix, re-review, merge the branch and deploy. | **G4:** approve creating test accounts and test data, and a cleanup list | Every test passes. Deploy only afterwards. |
| G | Record the ids 03 will touch; recheck P2. Apply **03**. Run V1-V3, the security advisor and a full click-through as Owner, Manager and Employee. | **G5** | V1-V3 return what the plan expects; no advisor errors besides the expected `search_users` notice. |
| H | Migration **04**: identify the records, then apply. | **G6, separate** | Counts match what you approved. |
| I | Migration **05**. | **G7, separate** | Verification submit works without identity fields. |
| J | Private bucket for proofs, chat and task files. | Own plan and approval | Written when you ask for it. |

Migrations are applied from the **Supabase SQL editor by you** (recommended): you see exactly what runs and I never hold write access. The dashboard editor records no migration history; Phase 1 reconciles that. The alternative is a temporary write connector for me, which needs you to remove `read_only=true`, approve each call, and add it back afterwards.

---

## 5a. Stage A result (2026-12-10)

Branch `phase-0-security`, 9 commits ahead of `main`, working tree clean.

| Check | Result |
|---|---|
| Unit tests (`npm --prefix server test`) | 10 of 10 pass. They cover role rules and input handling only. |
| All 32 server modules load with placeholder credentials | Pass |
| `node --check server/src/server.js` | Pass |
| Client production build | Pass |
| Client lint | 0 errors, 80 warnings (almost all existed before; the unused `Modal` import in `Departments.jsx` is one of them) |

**Not tested:** anything that talks to the database or to Supabase Auth, including every authorization path in the controllers, the socket handshake, and username login. Those are covered by the rehearsals (stage C) and the live tests T1-T21 (stage F).

Differences from the diffs document: the diffs were applied as full rewrites of `company.controller.js`, `department.controller.js`, `chat.controller.js` and `verification.controller.js`, and `server.js`; the global error handler no longer returns raw error text for 5xx responses.

Found, not changed (existing behaviour):

- `TaskVerifications.jsx` sends `Reject` without a reason, but the server requires one, so rejecting a proof currently always fails with "A reason for rejection is required". Needs a reason prompt.
- Completing all subtasks still skips the proof-of-work requirement.
- `getCompanyDetails` returns the company `invite_code` to every member.
- Removing `resolve-email` means any older cached frontend can no longer sign in by username; it must be reloaded.

---

## 6. Execution checklist

| # | Action | Who | Needs your approval first |
|---|---|---|---|
| 1 | Approve this revised plan | **You** | n/a |
| 2 | Create folder `C:\WorkSphereBackups\2026-12-10` | **You** | No |
| 3 | Check the Supabase dashboard: Database, Backups. Tell me what your plan offers | **You** | No |
| 4 | Screenshot Auth providers, SMTP and URL settings, and Storage bucket settings, into the backup folder | **You** | No |
| 5 | Tell me where the Express server is hosted (sets `TRUST_PROXY`) | **You** | No |
| 6 | Create branch `phase-0-security`; first commit: `.mcp.json`, `.gitignore` env patterns, `.env.example`, `CLAUDE.md`, docs, ops, rollback, migration files | **Me** (in your Terminal panel) | Yes, step 1 |
| 7 | Implement the code changes in small commits (server utilities and role rules first) | **Me** | Yes, step 1 |
| 8 | Build, syntax-check and unit-test | **Me** | Yes, step 1 |
| 9 | Review the diff with you before any database work | **Me and You** | n/a |
| 10 | Run `export_schema.sql` and `export_data.sql` read-only (through the connector, or you paste them into the SQL editor) | **Me or You** | **G0** |
| 11 | Save both results into the backup folder (I can write them there if the app allows it; otherwise you save the cell) | **Me or You** | G0 |
| 12 | Check the backup files (section 3.2) | **Me** | G0 |
| 13 | Run preflight P1-P4; confirm P1 shows your account | **Me** (read-only) | G0 |
| 14 | Write the rehearsal assertion blocks and rollback checks; you review them | **Me** | Yes, step 1 |
| 15 | Run the rehearsals for 01 and 02 (rolled back) | **You** in the SQL editor, or me | **G1** |
| 16 | Apply 01; run verification; smoke test | **You** (apply), **Me** (verify) | **G2** |
| 17 | Apply 02; verify | **You**, **Me** | **G3** |
| 18 | Create test accounts and data, run T1-T21, clean up | **Me** (with your sign-in help where needed) | **G4** |
| 19 | Merge and deploy the code | **You** (deploy), **Me** (merge prep) | After 18 |
| 20 | Record ids, recheck P2, apply 03, verify | **You**, **Me** | **G5** |
| 21 | Dashboard: bucket size and type limits; leaked-password protection | **You** | After 20 |
| 22 | Migration 04 | **You** | **G6** |
| 23 | Migration 05 | **You** | **G7** |
| 24 | Delete the data backup | **You** | After verification |

I cannot sign in for you, paste secrets into `.env` files, create dashboard settings, or approve my own database changes.

---

## 7. Things that could go wrong with this approach

- **Rehearsals take brief locks on the live database.** The tables are small and idle, so this is low risk, but it is why they need approval (G1).
- **The rehearsal is only as good as its assertions.** Triggers written in PL/pgSQL fail only when they run, so each trigger gets an explicit test.
- **Application tests after stage E run against live data**, with test accounts that must be removed afterwards (G4).
- **Between 01 and the code deploy** the old API still permits Manager-to-Owner invitations, and 01 no longer includes the Owner-protection trigger, so that gap stays reversible; close it early with the role validation code (sequence step 3).
