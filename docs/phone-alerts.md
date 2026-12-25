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

- Someone writes to you, or in a channel you are in (see below).
- Someone gives you a task.
- Your work is sent back.
- Someone asks to join with your link, or you are accepted (`docs/join-by-link.md`).
- Someone you gave a task, or whose department you manage, says they are stuck (`docs/staff-screen.md`).
- Your leave request is decided.
- A task of yours is due tomorrow, or became late (`docs/deadline-reminders.md`).

Nobody is alerted about their own action. Each person turns alerts on for each phone, in Menu, under "This phone". Signing out turns them off for that phone.
On iPhone, alerts work only after the app is added to the Home Screen.

## Chat messages

`server/utils/chat-alerts.js` sends them, two seconds after the message. Anyone who has the chat open has read it by then, on any device, and gets no alert. A message deleted within that time sends nothing.

- Messages of one chat are one alert with the last five lines (`client/src/sw.js`). Reading the chat on that phone removes it.
- Someone who muted the chat gets none, unless they are mentioned (docs/chat-plan.md).
- Tapping it opens the chat, in the right company.
- Deleting a message for everyone does not take back an alert a phone already shows.
- The alert shows the words of the message. People who do not want that on the lock screen can hide it in their phone's settings.

## Sound

Web apps cannot choose the sound of a phone's alert, on Android or iPhone. So:

- **App open**: it plays its own sound, `client/src/assets/notification.mp3` (`client/src/services/sound.js`), for chat messages and notifications, except in the chat being read. The switch is in Menu on phones and in the account menu on computers.
- **App closed**: the phone plays its own sound. On Android, Menu offers the file, to be chosen for Goalstrand in the phone's settings where the phone allows it.
