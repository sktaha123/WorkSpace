# Deleting an account, and handing over a company

Profile, "Delete my account". The rules were agreed on 26 December 2026.

## Why the row stays

Most tables point at `auth.users` with `on delete cascade`. **Never delete a user in the Supabase dashboard**: their attendance, leave, messages and private chats go with them, and every company they own with all its work. The app removes the details and keeps the row, so the work stays with the company.

| Removed after 7 days | Kept by the company |
|---|---|
| Email, password, Google link, phone, photo, bio, skills, username | Tasks, photos of the work, who approved it |
| Notifications, phone alerts, followers, invitations | Attendance and leave |
| Place in every company, department, project and group | Messages and votes |

The name stays on that work as "Ravi Patil (left)".

## Steps

1. **Close** (`POST /api/auth/account/close`): the person proves it is them (`server/utils/prove-identity.js`: the password, or a Google sign-in of the last 10 minutes). `close_account` takes them out of every company, ends every session, stops phone alerts and marks their open tasks "Needs a new person". Owners and admins get a notice.
2. **7 days**: signing in shows only "Keep my account" (`AccountClosing.jsx`). `authenticateToken` refuses everything else with the code `ACCOUNT_CLOSING`. `POST /api/auth/account/keep` puts back their companies, groups, name and tasks.
3. **Erase**: `server/jobs/erase-accounts.js` runs with the other timed jobs, removes their profile photos and calls `erase_account`. Their email address is free for a new account.

`profiles.closing_at` says an account is closing or gone, and `erased_at` that it is gone. Search, invitations and public profiles leave out everyone with `closing_at`.

## Owners

`close_account` refuses anyone who owns a company. They first hand it over, or close it (docs/close-company.md): Company settings, "Hand over the company" (`POST /api/companies/:id/hand-over`). The new owner must be an active member, and the old one becomes an admin. This is the only way an owner's role can go down (`private.protect_owner_membership`).

A closed company does not count. If its owner deletes their account, only another owner can still open it again.

## Good to know

- Backups made before the 7 days are over still hold the details. After restoring an old backup, the accounts in it that were deleted since must be deleted again.
- The number of days is in migration 47 and `server/config/account.js`.
