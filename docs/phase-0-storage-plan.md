# Phase 0 / Storage: private buckets and signed URLs

Status: COMPLETE (2026-12-10). S0 plan approved; S1 migration 06 applied; S2 code merged (PR #2,
commit 624b3e3); S3 moved 2 proof images (script `server/scripts/migrate-proofs-to-private.js`);
S4 deleted the 2 public originals (script `server/scripts/delete-legacy-proofs.js`, which checks the
private copy's size and readability first). Final state: avatars 3 and logos 6 in the public buckets,
2 proofs in `worksphere-private`. Not verified: proof images loading in the deployed browser UI.
Date: 2026-12-10. Builds on decision B13 (approved 2026-12-08): avatars and logos stay
public until Phase 2; work files move to a private bucket before real data.

## 1. What exists today (verified 2026-12-10, read-only)

| Bucket | Public | Contents | DB references |
|---|---|---|---|
| `worksphere-avatars` | yes | `avatars/`: 3 files, 0.65 MB | `profiles.avatar_url`: 2 |
| `worksphere-files` | yes | `logos/`: 6 files, 0.42 MB | `companies.logo`: 2 |
| `worksphere-files` | yes | `verifications/`: 3 files, 7.6 MB (one is `application/octet-stream`) | `tasks.verification_image_url`: 2 |
| `worksphere-files` | yes | `chat/`, `tasks/`: no files | `messages.file_url`: 0; `task_files` table does not exist |

- Neither bucket has a size limit or an allowed-type list. `storage.objects` has no policies,
  so only `service_role` (the Express server) can write. Reads work for anyone because the
  buckets are public.
- Every upload goes through Express (`auth.controller.js`, `company.controller.js`,
  `chat.controller.js`, `task.controller.js`). The browser never talks to Storage.
  Phase 0 already added size and MIME limits in the Multer layer.
- The only sensitive files today are the task proof images (`verifications/`). Anyone with the
  URL can open them, with no login.
- The client never renders `messages.file_url` (grep finds no use), so chat attachments are
  uploaded but not shown. `proof_of_work.image_urls` holds client-supplied https links, not
  storage objects (0 rows anyway).

### Problems found while preparing this plan

1. **Proof images leak through sockets.** `submitTaskVerification` and others emit the whole
   task row to the `company_<id>` room, including `verification_image_url` and
   `verification_note`, to every member. That contradicts decision B8 (employees must not see
   others' proofs) regardless of bucket privacy. Fix: strip those fields from broadcasts.
2. **`uploadTaskFile` is broken.** It uploads the object and then inserts into `task_files`,
   which does not exist, so it always returns 500 and leaves an orphan object. The table is a
   Phase 1 item. Until then this endpoint must not accept uploads.
3. **Deleting a task or chat never deletes its files.** Orphans accumulate. Phase 2.

## 2. Decisions to confirm

| # | Decision | Recommendation |
|---|---|---|
| S1 | New private bucket, or flip `worksphere-files` to private? | **New bucket `worksphere-private`.** `worksphere-files` also holds public logos; flipping it would break them. |
| S2 | What goes in the DB: URL or path? | **Path** (e.g. `proof/<companyId>/<taskId>/<ts>_<name>`) in the existing columns. The API turns it into a short-lived signed URL when it responds. No schema change. |
| S3 | Signed URL lifetime | **1 hour** for proofs and attachments. Short enough to limit sharing, long enough for a normal session. A page left open longer needs a refresh. |
| S4 | Three existing proof objects (test data) | **Migrate them** with a small script (copy, update 2 rows, then delete the originals). Cheap, and tests the migration path. Alternative: delete them and null the 2 URLs. |
| S5 | Add file-content sniffing (magic bytes), not just the client-declared MIME type? | **Phase 2.** It needs a new dependency. Private buckets plus type allow-lists remove the script-in-browser risk first. |
| S6 | Avatars and logos | **Stay public** (B13). Only add bucket size and type limits. |

## 3. Design

- **Bucket `worksphere-private`**: private, 10 MB limit, allowed types = images, PDF, text,
  CSV, Office documents (the same list as `fileUpload`). No `storage.objects` policies:
  default deny, only `service_role` reads and writes.
- **Paths include the company**: `proof/<companyId>/<taskId>/...`, `chat/<companyId>/<chatId>/...`,
  `task/<companyId>/<taskId>/...`. Authorization is always checked on the server
  from the database (`requireTask`, `requireChat`) before a URL is signed. Never trust the path.
- **Signing**: one helper `server/utils/storage.js`: `uploadPrivate(...)`, `signPath(path)`,
  `signMany(paths)` using `createSignedUrls` (batch). Legacy values that already start with
  `http` are returned unchanged, so old rows keep working during the migration.
- **Where signing happens** (every place that returns `verification_image_url` or
  `file_url`): `getTasks`, `getPendingVerifications`, `reviewTaskVerification`, `submitTaskVerification`,
  project detail, `getChatMessages`, `sendMessage` (and its `new_message` socket event).
  Existing B8 redaction still applies first: non-managers never get the field at all.
- **Socket payloads**: remove `verification_image_url` and `verification_note` from every
  `task_updated`/`task_created` broadcast (they are loaded through the API on demand).
- **Client**: no new storage code. It already renders whatever URL the API returns. The
  only change is to re-fetch when an image fails to load (expired link), if testing shows it matters.
- **Uploads**: keep the Multer limits. Proof uploads write to the private bucket;
  chat attachments write there too; `uploadTaskFile` stays disabled (returns 501 with a clear
  message) until `task_files` exists in Phase 1.

## 4. Stages and gates

| Stage | What | Reversible? | Gate |
|---|---|---|---|
| S0 | Approve this plan and decisions S1 to S6 | n/a | you |
| S1 | **Migration 06** (file only): create `worksphere-private` with limits; set size and type limits on the two public buckets. Additive. I send the file, you run it, I verify by reading `storage.buckets`. | Yes (drop the new bucket; reset limits) | approve running 06 |
| S2 | **Code PR**: `utils/storage.js`, dual-read of legacy URLs and new paths, new uploads to the private bucket, socket payload stripping, `uploadTaskFile` disabled, unit tests, extended live test (section 5). Local test against the live project (self-cleaning), then PR, merge, Render and Vercel deploy. | Yes (revert PR) | approve the PR merge |
| S3 | **Data migration script** (`server/scripts/migrate-proofs-to-private.js`, dry-run by default): for each `tasks.verification_image_url` pointing at `worksphere-files/verifications/`, copy the object to the private bucket, write the new path to the row, and keep the original. Also reports objects with no referencing row. | Yes until S4, because originals are kept | approve running it (dry run first, then real run) |
| S4 | Verify in the app, wait a short bake period, then delete the original public objects under `verifications/` (and orphan `tasks/`, `chat/` objects if any). | **No** (deletes files) | separate explicit approval |

Nothing changes in production until S1. The code in S2 works before and after the data move
because of the legacy-URL fallback.

## 5. Tests (extend `server/scripts/phase0-live-test.js`)

| ID | Test | Expected |
|---|---|---|
| ST1 | Assignee uploads a proof image | Row stores a path, response carries a signed URL that returns 200 and the image |
| ST2 | The raw public URL form `/object/public/worksphere-private/...` | 400 or 404, never the file |
| ST3 | Member of another company requests the task or timeline | 404, no URL |
| ST4 | Employee (not the assignee, not a manager) lists tasks | No `verification_image_url` or note at all (B8) |
| ST5 | `task_updated` socket event received by an ordinary member after a proof submission | No `verification_image_url`, no `verification_note` |
| ST6 | Chat attachment in a DM | Participants get a signed URL; a third member and the Super Admin get 404 |
| ST7 | Upload types: SVG, HTML, 11 MB | 415, 415, 413 (already tested, keep) |
| ST8 | Legacy row with a public URL | Returned unchanged (fallback) until migrated |
| ST9 | After S3: migrated task | Signed URL works; old public URL still works until S4; after S4 returns 404 |

## 6. Rollback

- S1: remove the bucket and reset the limits (stored in `storage.buckets`, restorable from the
  recorded values: both public buckets currently have no limits).
- S2: revert the merge commit. Rows already holding a path would then show a broken link; the
  fallback keeps legacy rows safe, so keep new uploads to a minimum (test data only) until S3 is verified.
- S3: originals are kept, so restoring is "write the old URL back" (the script logs every id and old value).
- S4: not reversible. Do it only after the app has been used on the new paths.

## 7. Risks and limits

- Signed URLs expire. A tab left open for more than an hour shows broken images until reload.
- A signed URL works for anyone who has it until it expires. It is not tied to a user. (The
  trade-off for not proxying every file through Express, which would cost bandwidth on a free Render instance.)
- Free-tier Render cold starts add up to a minute to the first request. Unchanged by this plan.
- The migration depends on Supabase Storage's `copy` API through the service-role key.
  Dry run first; the script refuses to run without `--apply`.
- Backups: Supabase database backups do not include storage objects. The 3 existing files are
  test data; the script keeps originals until S4, which is the only safety net.

## 8. What I need from you

1. Approve or change S1 to S6.
2. After the plan is approved: run migration 06 in the SQL editor (S1), approve the PR merge (S2),
   approve the migration script (S3), and separately approve the deletion (S4).
3. Dashboard-only: leaked-password protection (Authentication, Passwords). Nothing in storage needs the dashboard.
