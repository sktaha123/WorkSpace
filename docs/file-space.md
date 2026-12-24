# File space per company, and files in chat

Each company has its own space for files. The owner's decision (2026-12-24): 100 MB to start with, more with the paid plans that come later.

## The limit

- `companies.plan` says which plan a company is on. What a plan includes is one line in `server/config/plans.js` (`storageMb`). Today there is only `FREE`.
- `companies.storage_limit_mb` is a limit agreed with one company, instead of its plan's. Empty for everyone else.
- **A new plan:** add a line to `PLANS`, then set `plan` on the companies that have it. The app shows the plan's name and limit by itself.

## What counts

Chat photos and files (previews included), task files and task proofs. All are in the private bucket under `kind/<company>/...`. `public.company_storage()` adds up the stored files themselves, so the number cannot drift. Company logos and profile photos are small, have their own limits and do not count for the company, only for the whole app.

`storeFiles` in `server/utils/company-files.js` is the only way a company's file is stored. It refuses a file (413) when:

1. the company's space would be passed (`COMPANY_FULL`), also when several people send at the same moment, or
2. all companies together would pass `STORAGE_TOTAL_LIMIT_MB` (default 800, `TOTAL_FULL`). Supabase's free plan has 1 GB for the whole app, and above it blocks every file, so about 8 full companies fit. Raise both together.

The reservation for "at the same moment" lives in the server's memory. That is right for one server, which is the rule for chat anyway (`docs/chat-plan.md`).

Text messages always work. Owners get a notification when 80% and 95% are passed.

## Freeing space

- Nothing is deleted by itself.
- Deleting a message for everyone, a task or a project also deletes its files.
- Owners and Admins: Company profile, File space, removes chat files older than 30, 90 or 180 days. The messages stay and say "removed to free space". Task files and proofs are not touched.
- Backups made before still hold the files.

## Photos

Photos are made smaller on the phone, before they are sent (`client/src/utils/photo.js`):

- About 2 megapixels (1600 x 1250), never below 720 on the short side so that long screenshots stay readable.
- At most about 450 KB: the quality goes down in small steps only when needed. A detailed 6 MB test photo became 0.4 MB.
- Small PNG and WebP pictures, and GIFs, stay as they are.
- Where the photo was taken is dropped with the rest of the camera's notes.
- Chat also makes a preview of about 40 KB. A conversation loads previews; the full photo loads when it is opened.

Task proofs use the same step, so photos over 5 MB no longer have to be refused. Profile photos are made 0.25 megapixels.

Other files in chat: PDF, Word, Excel, PowerPoint, CSV and text, up to 5 MB. No videos.

The server gives the same link to a file for 30 minutes (each works for 60), so a phone does not download a picture again. An open conversation gets new links every 25 minutes.
