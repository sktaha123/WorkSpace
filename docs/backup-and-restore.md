# Backup and restore

Written 2026-12-11 (Phase 2 / P2-3). Applies to the live Supabase project on the **free plan**, which has **no automatic backups** (they are a Pro feature) and pauses after about a week without activity. These scripts are the only backup.

## 1. What a backup contains

| Included | How |
|---|---|
| All 21 public tables, every row | `data.json` |
| Every storage object (avatars, work files, private proofs) | `files/<bucket>/...`, listed in `storage_manifest.json` |
| The sign-in accounts: id, email, providers, metadata (no passwords) | `auth_users.json` |
| Row counts and a SHA-256 checksum of every file | `backup_manifest.json` |

| NOT included | Why and what to do |
|---|---|
| **Passwords** | The API cannot export password hashes. After a restore, email-and-password users must set a new password. **There is no forgot-password page yet** (see `docs/phase-2-auth-email.md`), so build it before relying on a restore. Google users are unaffected. |
| **The schema** | It is in git: `supabase/baseline_after_phase1.sql`, then every later file in `supabase/migrations/` (today: 12). |
| **Dashboard settings** (Auth URLs, providers, SMTP, bucket settings) | Re-enter by hand. See `docs/phase-2-auth-email.md`. |
| **Edge functions, secrets, Render and Vercel settings** | None are used or stored here. Keep your own copy of the Render environment variable names. |

A backup holds personal data and private files. The scripts refuse to write inside the repository or inside OneDrive.

## 2. Take a backup

```powershell
cd server
npm run backup
npm run backup:verify -- "C:\WorkSphereBackups\<the folder it printed>" --live
```

- The default folder is `C:\WorkSphereBackups\<date_time>`. It is created new each time and never overwrites a previous backup.
- It prints counts only. It never prints rows or keys.
- `backup:verify` checks every table is present, counts match the manifest, every file matches its checksum, every foreign key points at a row inside the backup, and every profile has an account. `--live` also compares the counts with the live project right now.

- A migration is merged before it is applied, so the table list can name a table the live project does not have yet. The backup tolerates exactly that case (PostgREST error `PGRST205`): the table is stored as empty, listed under `missing_tables` in `backup_manifest.json`, and a warning is printed. Verify shows it as its own line and, with `--live`, accepts the table being absent. Any other error still fails the backup.

- Exit code 0 means every check passed. Do not trust a backup that was not verified.

**How often:** weekly while the project is small, and always before a migration or a risky change. Set a recurring reminder; nothing runs on its own.

**Where to keep them:** the backup folder is on your computer only. A computer failure loses it. Copy the verified folder to an **external drive or an encrypted archive** that is not synced to OneDrive. Keep the last 4 weekly backups and delete older ones, since each holds personal data.

**Keep the project awake:** a free project pauses after about a week of no activity. Normal use of the app prevents it; if the app sits unused for a week, open it once. A paused project can be restored from the dashboard, but a long pause is a risk.

## 3. Restore (disaster recovery)

Use this only if the live project is lost or corrupted. `restore.js` is built so it cannot damage a healthy project: it does nothing without `--execute`, needs the project reference typed back, and refuses any target that already contains rows.

1. **Create a new, empty Supabase project.** (On the free plan you must first free a slot, for example by deleting the broken project.)
2. **Apply the schema in order** in the SQL editor: `supabase/baseline_after_phase1.sql`, then each file in `supabase/migrations/` numbered after 11 (today `20261211000012_p2_fk_indexes.sql`). The baseline creates the tables, constraints, triggers and policies. Check that the three storage buckets exist (`worksphere-avatars`, `worksphere-files`, `worksphere-private`); create any that are missing with the same settings as before (avatars public, files public, private not public).
3. **Point the server at the new project.** In `server/.env` set `SUPABASE_URL`, `SUPABASE_ANON_KEY` and `SUPABASE_SERVICE_ROLE_KEY` of the new project (you type these yourself). Update Render and the Vercel client variables the same way.
4. **Recreate the sign-in accounts** with the same ids as in `auth_users.json`. This step is manual and is **not scripted or tested**: profiles reference these ids. Without matching ids the restore stops with "have no sign-in account on the target".
5. **Dry run:** `npm run restore -- "<backup folder>"`. It must say "Dry run clean".
6. **Restore:** `npm run restore -- "<backup folder>" --execute --confirm-ref <project reference>`. The reference is the first part of the project URL and is printed by the dry run.
7. **Check:** `npm run backup` against the new project, then `npm run backup:verify -- "<new folder>"` and compare its counts with the old backup's `backup_manifest.json`. Sign in, open a task, open a proof image, send a chat message.
8. Email-and-password users set a new password.

## 4. What is and is not proven

| Proven | Not proven |
|---|---|
| Backing up the live project works and the result verifies, including checksums and a live comparison (2026-12-11). | **A restore into a real empty project has never been run.** There was no second project (free plan) and no local Postgres to use. |
| The restore logic is unit tested against a fake client: dry run writes nothing, a non-empty target is refused, missing accounts or buckets are refused, write order puts parents and parent tasks first, errors stop the run. | Real-database behaviour: constraint and trigger interactions, the account recreation step, and timing. |
| Restore refuses the live project in both ways it could be pointed at it (checked 2026-12-11). | Any step that depends on dashboard settings. |

**Run a real drill the first time you can create a second project** (after an upgrade, or after freeing a slot): do steps 1 to 7 on it, then delete it. Until then, treat the restore as a well-checked plan, not a tested procedure, and keep verified backups in two places.
