# WorkSphere Phase 0: Security plan

**Status:** plan and revised sequence **approved 2026-12-08**, including decisions B1-B11 and B13 (section 2). Steps 11 and 12 (irreversible deletions) still need separate explicit approval.

**Superseded in part (2026-12-10):** there is no separate dev project. Section 1.2, section 1.3 and the sequence in section 5 below are replaced by [phase-0-execution-plan.md](phase-0-execution-plan.md), which adds the backup and recovery strategy, stage gates and the execution checklist.

**Phase 0 is COMPLETE (2026-12-11).** This document is kept as the historical plan. The result is recorded in [../supabase/baseline_after_phase1.sql](../supabase/baseline_after_phase1.sql): row level security on all 21 public tables, no table grants to `anon` or `authenticated`, server-only write guards, no identity-document columns, and a private storage bucket for proofs and task files. Phase 1 (schema integrity) is complete as well; see [phase-1-plan.md](phase-1-plan.md). The sentence that used to stand here, "implementation has not started", is out of date.

**Based on:** the audit of project `ugevfnvgrtxjpbmdylfs` dated 2026-12-05, and the review of 2026-12-07.

| File | Contents |
|---|---|
| This document | Decisions, rollout, SQL overview, breakage, tests |
| [phase-0-code-diffs.md](phase-0-code-diffs.md) | Server and client code changes |
| [../supabase/migrations/](../supabase/migrations/) | Five `20261205*` SQL files |

---

## 1. Blockers: what I need from you

Implementation starts once 1.1 and 1.2 are done.

### 1.1 Git

Done: Git 2.56.1 is installed. Neither `.env` file was ever committed, so no key rotation is needed.

### 1.2 ~~A dev Supabase project and schema baseline~~ (superseded)

Not needed. The existing project is used, with read-only exports and rolled-back rehearsals instead; see [phase-0-execution-plan.md](phase-0-execution-plan.md). The text below is kept only for reference.

A **second Supabase project** (`worksphere-dev`), not a branch: this project has no migration history to build a branch from.

1. Create `worksphere-dev` in the Supabase dashboard.
2. Install the PostgreSQL 17 (or newer) client tools, which include `pg_dump`.
3. Create the folder `supabase/baseline`, then run this yourself. It reads the schema only. Take the connection string from the dashboard; do not paste it into chat.

```powershell
pg_dump --schema-only --schema=public --no-owner --file="supabase/baseline/live_schema.sql" "<PRODUCTION_CONNECTION_STRING>"
```

The dump also captures the live definitions of `handle_new_user`, the other functions and every policy, which are needed for rollback (review item R8). The `on_auth_user_created` trigger and the two storage buckets are outside `public`; I add them in a dev bootstrap file.

4. Put the dev URL and keys into `server/.env` and `client/.env` yourself, keeping copies of the current files **outside the project folder** until `.gitignore` is updated in the first commit.
5. Give me the dev project ref (not a key) if you want me to inspect it.

### 1.3 Supabase connector

The connector now needs authorization: run `/mcp` and authorize `supabase`. `.mcp.json` points at production with `read_only=true`. Phase 0 needs no write session from me.

### 1.4 Information

- Where is the Express server hosted? This sets `TRUST_PROXY` for login rate limiting.
- Confirm your account is the Super Admin (query P1, section 6).

### 1.5 Dashboard setting (yours to make, after dev testing)

Storage bucket limits: `worksphere-avatars` 2 MB, `worksphere-files` 10 MB, with the MIME types listed in the code diffs. Also enable leaked-password protection if your plan offers it.

---

## 2. Approved decisions (2026-12-08)

### Role rules

| Actor | Can invite or assign | Can change or remove |
|---|---|---|
| Owner | Owner, Admin, Manager, Employee | Admins, Managers, Employees |
| Admin | Manager, Employee | Managers, Employees |
| Manager | Nothing | Employees' department, only in departments they manage |
| Employee | Nothing | Nobody |
| Super Admin | Changed 27 December 2026: only what the company gave them, like anyone else. The admin console is separate | As their role |

Nobody changes their own role. Nobody can demote an Owner.

### Business decisions

| ID | Decision |
|---|---|
| B1 | Several Owners allowed. Only an Owner (or Super Admin) promotes to Owner, with a confirmation dialog. Promotion is permanent; an ownership-transfer flow is planned for later. |
| B2 | Admins cannot modify other Admins. |
| B3 | Managers cannot invite (API now matches the UI). |
| B4 | Managers move only Employees, only within departments they manage. |
| B5 | Nobody approves their own leave or task proof, except an Owner. A manager completing their own task sends it to review. |
| B6 | Verification: Owner and Admin submit and view. |
| B7 | Employees see only their own attendance. |
| B8 | Employees still see project task titles and status, but not proof images or notes on others' tasks. |
| B9 | Employees may edit titles and checklists of their tasks, as task permissions allow. |
| B10 | Super Admin cannot read direct messages. |
| B11 | "Manager" means the departments they manage; applied to B4 in Phase 0, wider scoping later. |
| B13 | Avatars and logos stay public until Phase 2. Work files (proofs, chat and task files) move to a private bucket before real data (step 9). |

The Phase 3 OKR and performance-review permissions are not decided yet.

---

## 3. Design decisions

| Decision | Reason | Trade-off |
|---|---|---|
| The browser gets **no direct table access**. All data goes through Express. | The client only touches `profiles` today. Removing grants closes every REST hole at once. | A future Supabase Realtime feature needs an explicit `SELECT` grant. |
| Read policies are written now, with a membership helper, but **without grants**. | Rules are reviewable and a later grant is safe by default. | Inert, so they must be tested by granting temporarily on dev. |
| **No write policies.** | One write path, one place for business rules. | Server authorization must be correct; hence the tests. |
| Protected columns also have **triggers**. | Still enforced if someone re-grants a table. | Some duplication. |
| The Owner-protection trigger binds the **server** too, and arrives in migration 03. | A controller bug cannot demote an Owner; adding it only after role checks ship avoids freezing an escalation (R1). | Ownership transfer will need a dedicated function. |
| Super Admin stays in `profiles.system_role`, locked. | No email list in code. | None significant. |
| Username sign-in moves to `POST /api/auth/login`. | Emails never reach an unauthenticated caller. | The server handles the password in transit; Supabase sees the server's IP. |
| Aadhaar and national ID are **removed**, not encrypted. | You chose to stop collecting; only test data exists. | Irreversible. |

---

## 4. Migrations

| # | File (`supabase/migrations/20261205...`) | Does | Safe with current code? |
|---|---|---|---|
| 01 | `000001_p0_emergency_lockdown` | Revokes client grants (keeps narrow `profiles` columns), drops loose policies, guard triggers, blocks client RPC, `system_role` check. **No owner trigger.** | Yes by design; verify on dev |
| 02 | `000002_p0_functions_policies` | Helpers (Managers assign nothing), pinned `search_path`, `search_users`, `accept_invitation`, `find_user_id_by_email`, `chats.initiator_user_id`, inert read policies | Yes (additive) |
| 03 | `000003_p0_final_lockdown` | Removes remaining `profiles` access, drops `search_users_global`, **adds the owner trigger**, expires stale invitations, `APPROVED` to `VERIFIED` | **No.** After code deploy |
| 04 | `000004_p0_data_cleanup_DESTRUCTIVE` | Erases identity values, deletes legacy direct chats | Separate approval (step 11) |
| 05 | `000005_p0_drop_identity_columns_DESTRUCTIVE` | Drops two columns | Separate approval (step 12) |

**Do not run `supabase db push`.** With no migration history it would try to apply every file, including the three old ones and the destructive ones. Apply one file at a time in the SQL editor until Phase 1 establishes history.

---

## 5. Implementation sequence

| Step | Work | Class | Status |
|---|---|---|---|
| 0 | Git, dev project, baseline (captures live definitions), revise files for review items R1-R6 | A | Files revised 2026-12-08; Git and dev project pending (section 1) |
| 1 | Business decisions B1-B11, B13 | B | **Approved** |
| 2 | Migration 01 on dev, test, then production | A | Waiting for dev |
| 3 | Role validation in invite and role endpoints | B | Approved; ship early |
| 4 | Migration 02 | A | |
| 5 | Tenant checks, socket authentication, username login, Super Admin flag, upload limits | A | |
| 6 | Restrictions: tasks, attendance, verification, self-approval, project proofs (B4-B9) | B | Approved |
| 7 | Stop collecting identity data in UI and API | A | |
| 8 | Deploy and test, then migration 03 (owner trigger, normalisation) | A | |
| 9 | Private bucket for proofs, chat and task files, with signed URLs | B | Approved (B13); detailed diff to follow |
| 10 | *(merged into step 8: the reversible cleanup is now part of migration 03)* | | |
| 11 | Migration 04: erase identity values, delete old direct chats | **C** | Needs separate approval |
| 12 | Migration 05: drop the identity columns | **C** | Needs separate approval, independent of 11 |

Deferred: private avatars and logos (Phase 2); missing tables, constraints and one progress formula (Phase 1); ownership transfer and wider Manager scoping (Phase 1 or 3); OKRs and performance reviews (Phase 3).

### What migration 01 alone does and does not close

Closes: Super Admin self-promotion, forged-invitation takeover, open invitation and project-member access, anonymous phone harvesting.

Does not close: email harvesting through `resolve-email`, cross-company API access, unauthenticated sockets, role escalation through the API (step 3), task permission bypass.

---

## 6. SQL to run yourself

### Preflight (before 01)

```sql
-- P1. Who is Super Admin? Expect only your account.
select p.id, u.email from public.profiles p
join auth.users u on u.id = p.id where p.system_role = 'SUPER_ADMIN';

-- P2. Owner memberships that do not match the company owner. Expect no rows.
--     Re-run immediately before migration 03.
select m.* from public.company_members m
join public.companies c on c.id = m.company_id
where m.role = 'OWNER' and m.user_id <> c.owner_id;

-- P3. Usernames that collide when case is ignored. Expect no rows.
select lower(username), count(*) from public.profiles group by 1 having count(*) > 1;

-- P4. Invitations whose sender is not a member. Review any rows.
select i.id, i.company_id, i.role, i.status from public.invitations i
where not exists (select 1 from public.company_members m
  where m.company_id = i.company_id and m.user_id = i.sender_id);
```

### Super Admin bootstrap (only if P1 does not show your account)

```sql
update public.profiles set system_role = 'SUPER_ADMIN'
where id = (select id from auth.users where email = '<YOUR_EMAIL>');
```

Run it **before** deploying the new code, because the email fallback is removed. Do not commit your address into a migration.

### Before migration 03: record what it normalises

```sql
select id from public.invitations where status = 'PENDING' and expires_at <= now();
select id from public.companies where verification_status = 'APPROVED';
```

### Verification (after 03)

```sql
-- V1. Expect no rows.
select grantee, table_name, privilege_type from information_schema.role_table_grants
where table_schema = 'public' and grantee in ('anon', 'authenticated');

-- V2. Expect no rows.
select grantee, table_name, column_name, privilege_type from information_schema.column_privileges
where table_schema = 'public' and grantee in ('anon', 'authenticated');

-- V3. Only search_users should be true, and only for authenticated.
select proname, proconfig,
       has_function_privilege('anon', oid, 'execute') as anon,
       has_function_privilege('authenticated', oid, 'execute') as authenticated
from pg_proc where pronamespace = 'public'::regnamespace order by 1;
```

Then re-run the Supabase security advisor. Expect only a notice that signed-in users can execute `search_users`.

---

## 7. Irreversible operations (steps 11 and 12, not yet approved)

| ID | Migration | Action | Records at audit |
|---|---|---|---|
| D1 | 04 | Null `aadhaar_number` and `national_id_link` | 1 with Aadhaar; ID links not counted |
| D2 | 04 | Delete legacy direct chats and their messages | 2 chats; message count not measured |
| D5 | 05 | Drop both identity columns | schema |

Identify the exact records immediately before:

```sql
select id, company_id, aadhaar_number is not null as has_aadhaar, national_id_link is not null as has_link
from public.company_verifications where aadhaar_number is not null or national_id_link is not null;

select c.id, c.company_id, count(m.id) as messages from public.chats c
left join public.messages m on m.chat_id = c.id where c.type = 'DIRECT' group by c.id;
```

Backups: export chats and messages (chats restore first). Do not make a new copy of the identity values. Keep any export **outside the OneDrive folder** and delete it after about two weeks. Check what platform backups your Supabase plan provides before running either migration. Revoke sharing on any externally hosted ID documents.

---

## 8. What could break

| Area | Change in behaviour |
|---|---|
| Signup | Usernames become lowercase, 3-24 of `a-z 0-9 _ .`; taken names are rejected. Duplicate email prefixes get a suffix instead of failing. |
| Username login | Needs the API; 10 failed attempts per 15 minutes per IP. Breaks for the old client after 03. |
| Employees | Own attendance only; cannot change priority, deadline, effort or permissions; no proof material on others' project tasks. |
| Managers | Cannot invite or change roles; move only Employees within their departments; their own completed tasks go to review. |
| Admins | Cannot grant Admin or Owner or modify other Admins. |
| Approvals | Nobody but an Owner approves their own leave or task proof. |
| Direct messages | Old direct chats are hidden from one side after deploy; deleted only if step 11 is approved. |
| Verification page | Owner and Admin only; no ID fields. |
| Uploads | Size and type limits: avatar 2 MB, logo 500 KB, proof 5 MB (JPEG, PNG, WebP, GIF), files 10 MB; SVG and HTML rejected. |
| User search | At least 2 characters. |
| Invitations | Exact username or email only. |
| Sockets | Refused without a valid token; reconnect after refresh. |
| Ordering | New code before 02 breaks search, invitations and direct messages. 03 before new code breaks username login. |

Rollback: redeploying old code works until 03. After 03, fix forward, or restore the captured grants, policies and `search_users_global` (definitions from the baseline dump). Reverting 01 reopens critical holes.

---

## 9. Test plan (on dev)

Seed data: two companies (A, B); in A an Owner, Admin, Manager (managing one department) and two Employees; in B one Owner; one Super Admin; one account with no company. Automated tests use `node:test` against dev only.

| # | Test | Expected |
|---|---|---|
| T1 | REST `PATCH profiles` setting own `system_role` | Rejected (after 01 and after 03) |
| T2 | REST insert into `invitations`, `project_members`, `notifications`, `attendance` | Rejected |
| T3 | REST `PATCH companies` setting `is_verified` | Rejected |
| T4 | Anon REST read of `profiles.phone` (after 01); of anything (after 03) | Rejected |
| T5 | Signup, email and username login with the **old** client after 01 and after 02; confirm exactly 4 `profiles` policies remain after 01 | Works |
| T6 | Signup, email, username and Google login with the new client | Works |
| T7 | Wrong password; unknown username | Same 401, no email in any response; 11th failure gets 429 |
| T8 | B's Owner calls A's chat, subtask, timeline and reaction ids through B's URL | 404 |
| T9 | Third member of A, and the Super Admin, read a DM between two others | 404, not listed |
| T10 | Socket without token; with B's token joining A's rooms | Refused; no events |
| T11 | Removed member with an open socket; expired token reconnect | Receives nothing; reconnects after refresh |
| T12 | Manager invites anyone; Admin grants Admin or edits an Admin; anyone demotes an Owner (API, and SQL as `service_role` after 03) | All rejected |
| T13 | Accept an expired invite; another user's invite; an invite whose sender lost the role | Rejected |
| T14 | Employee edits another's task, own task `permissions`, lists with `assignedTo`, sees others' proof in project detail | Rejected, scoped or hidden |
| T15 | Employee updates own task status and subtasks | Works |
| T16 | Manager moves an Employee in own department; an Admin, or someone in another department | Works; rejected |
| T17 | Admin approves own leave or task proof; Owner approves own | Rejected; works |
| T18 | Super Admin pages with the DB flag; without it | 200; 403 |
| T19 | Verification submit and approve | Company shows `VERIFIED`; no ID fields anywhere |
| T20 | Upload 11 MB file, SVG avatar, `.html` chat file | 413, 415, 415 |
| T21 | `npm run build` for the client; server starts cleanly | Pass |

Also click through every page as Owner, Manager and Employee.

---

## 10. Commit sequence (branch `phase-0-security`)

1. `chore:` read-only MCP, ignore env variants, `.env.example`
2. `docs:` Phase 0 plan and review
3. `db:` migrations 01 and 02
4. `server:` role, input, access and upload utilities
5. `server+client:` invitation and role hierarchy (step 3)
6. `server+client:` username login, signup, Super Admin flag
7. `server:` tenant checks for chat, tasks, projects, attendance
8. `server+client:` Socket.IO authentication
9. `server+client:` approved restrictions B4-B9
10. `server+client:` upload limits; stop collecting identity numbers
11. `db:` migration 03
12. `db:` migrations 04 and 05 (only after separate approval)

New dependency: `express-rate-limit` (server). Its in-memory counter suits a single server instance.

---

## 11. Review changes applied on 2026-12-08

| Item | Change |
|---|---|
| R1 | Owner trigger moved from 01 to 03 |
| R2 | National ID link removed from the Super Admin page diff |
| R3 | `*` rejected in username lookups (PostgREST wildcard) |
| R4 | Reversible cleanup moved into 03; 04 holds only irreversible deletions |
| R5 | Socket `connect_error` refreshes the session and retries with backoff |
| R6, R7 | Section 8 corrected: signup survives 03; the pending-invite list is not displayed |
| R8 | Live definitions captured by the baseline dump (1.2) |
| B3-B10 | Reflected in migration 02 and the code diffs |
| Storage | Upload limits added to Phase 0; private work-file bucket is step 9 |
