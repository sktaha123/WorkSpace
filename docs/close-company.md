# Closing a company, and taking its data along

Company settings, for the owner only. The rules were agreed on 26 December 2026.

1. **Close** (`POST /api/companies/:id/close`, name of the company and password): `companies.status` becomes `CLOSED`. Nothing inside changes. `checkCompanyAccess` refuses every request with the code `COMPANY_CLOSED`, and everything that already stops for a suspended company stops too: reminders, summaries, repeating tasks, invite links, customer pages and live messages (`isOpen` in `server/config/closing.js`). Members get a notice and keep their accounts.
2. **30 days**: its owners see it in their profile under "Closed companies" with "Open again" (`POST /api/companies/:id/reopen`). Everything is as it was. A Super Admin cannot open it.
3. **Erase**: `server/jobs/erase-companies.js` runs with the other timed jobs. It removes the files first, then calls `erase_company`, which deletes the row and with it everything that belongs to the company.

`closed_at` is set exactly when the status is `CLOSED`. The number of days is in migration 48 and `server/config/closing.js`.

## Download (`GET /api/companies/:id/export`)

One Excel file with the sheets Tasks, People, Attendance, Leave and Goals. The server sends rows (`server/utils/company-data.js`), the app writes the file (`client/src/utils/xlsx.js`, no library). It is everything or an error, never a part. Phone numbers and email addresses of people are not in it, and neither are chats and photos.

## When adding something new

- A table that belongs to a company needs `references public.companies(id) on delete cascade`, or its rows stay behind.
- A private file must be stored with `privatePath` (`kind/company/owner/file`), or it stays behind.
- Something that runs by itself or opens without signing in must check `isOpen`.
- Backups made earlier still hold the company. After restoring an old backup, close or delete it again.
