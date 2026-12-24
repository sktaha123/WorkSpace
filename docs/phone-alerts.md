# Phone alerts and unread chat counts

Both need the tables in `supabase/migrations/20261224000017_p6_chat_reads_push.sql`. Alerts also need a key pair on the server.
Both were set up for the live app on 2026-12-24. The steps below are for a new environment.
Without them nothing breaks: unread counts and the "Alerts on this phone" row in Menu stay hidden.

## Set up

1. Run the migration above in the Supabase SQL editor. Its last comment block says how to undo it.
2. In `server/`, run `npm run push:keys`. It prints a public and a private key.
3. On the server host, set `VAPID_PUBLIC_KEY` and `VAPID_PRIVATE_KEY`, and optionally `VAPID_SUBJECT` (a `https:` or `mailto:` address; the client URL is used otherwise). Restart the server.

Never commit the private key. Changing the pair ends every existing subscription; people turn alerts on again.

## What sends an alert

- Someone gives you a task.
- Your work is sent back.
- Your leave request is decided.
- A task of yours is due tomorrow, or became late (`docs/deadline-reminders.md`).

Nobody is alerted about their own action. Each person turns alerts on for each phone, in Menu, under "This phone". Signing out turns them off for that phone.
On iPhone, alerts work only after the app is added to the Home Screen.
