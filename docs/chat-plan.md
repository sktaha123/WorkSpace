# Chat: improvement plan

Agreed order (2026-12-24). Each step is built, tested and released on its own.

| Step | What | Status |
|---|---|---|
| 1. Speed | Fewer steps per message, instant opening, better typing display | Live 2026-12-24 |
| 1. Speed | Move the API server from Oregon to Singapore, where the database is | Live 2026-12-24 |
| 2a. Control | Seen ticks, edit, delete for me or everyone, reply, copy, press and hold | Live 2026-12-24 |
| 2b. Alerts | Phone alerts for messages, the app's own sound (`docs/phone-alerts.md`) | Live 2026-12-24 |
| 2c. Files | Photos and files, and file space per company (`docs/file-space.md`) | Live 2026-12-24 |
| 2d. Unsent messages | Kept on the device and sent by themselves when the connection returns | Live 2026-12-24 |
| 2e. Basics | older messages, "new messages" line, jump to latest | Live 2026-12-24 |
| 3a. Mentions | @name in channels, with an alert and a mark in the list | Live 2026-12-24 |
| 3c. Search | Messages, photos and files by their words | Live 2026-12-25 |
| 3d. Tasks | Make a task from a message | Live 2026-12-25 |
| 3e. Pins | Pinned messages at the top of a chat | Live 2026-12-25 |
| 3f. Mute | No alerts from a busy chat for a while | Live 2026-12-25 |
| 3g. Groups | A chat that only the people in it can see | Live 2026-12-25 |
| 3h. Project chat | A chat for each project | Live 2026-12-25 |
| 3i. Links | Tap a link to open it, an email address to write, a phone number to call | Live 2026-12-26 |
| 3j. Voice | A spoken message of up to 2 minutes | Live 2026-12-26 |
| 3k. Task cards | A task in the chat, as it is now | Live 2026-12-26 |
| 3l. Announcements | Company news that everyone reads and managers write | Live 2026-12-26 |
| 3m. Polls | A question with choices, everyone votes | Live 2026-12-26 |
| Later | last seen, link previews, calls | When asked for |

Keeping the server awake needs a paid Render plan, so it is the owner's decision.

## Step 1: what changed

- **Sending** saves the message and checks the other person's membership at the same time, and takes the sender from the signed-in profile. Four waits for the database instead of six for a direct message.
- **Opening** a conversation again shows it at once from memory (`client/src/services/chatMemory.js`, emptied on sign-out), then catches up. The first time after starting, phones show what they kept from last time.
- **Messages leave one after the other**, so fast typing keeps its order. Unsent ones: see "Unsent messages" below.
- **Typing** (`client/src/hooks/useTyping.js`) also shows in the conversation list, and clears after 5 seconds without a sign of life. Who hears it is decided in `typingRooms` in `server/src/socket.js`: the company for a channel, only the other person for a direct chat.

## Measured

Two browsers and the real chat server code, with an artificial delay on each database call. Time from pressing Enter until the other person sees the message, median of 7:

| | Database 170 ms away (like today) | Database 4 ms away (like one region) |
|---|---|---|
| Before | 1285 ms | not measured |
| After | 781 ms | 71 ms |

A real message in the live log took 1352 ms, which matches the "before" figure. These leave out the time between the phone and the server.

## Step 2a: control over messages

The owner's rules (2026-12-24). The server enforces them (`server/controllers/message.controller.js`, `server/utils/chats.js`); the app shows the same ones (`client/src/utils/chat.js`).

| | Who | Until when | What is left |
|---|---|---|---|
| Edit | The sender | Until anyone else has seen it | "edited" next to it |
| Delete for everyone | The sender | Until half of the chat's people have seen it. In a direct chat that is the other person; in a channel of 10, five. No time limit | Nothing if nobody saw it, otherwise "This message was deleted" |
| Delete for me | Anyone in the chat | Always | Nothing, for that person only |

- **Seen** means the person had the chat open and visible at or after the moment the message was sent (`chat_reads`). The sender counts among the people of a channel, but not among those who saw it. People who left the company do not count.
- One tick: sent. Two: at least one other person has seen it, so it can no longer be edited. The message's menu names them.
- Messages from before 2026-12-24 count as seen by everyone, because that is when read times were first saved.
- Owners and Admins have no extra rights here: they cannot edit or delete someone else's message.
- Deleting for everyone removes the text and file from the database for good. Backups made before still hold them.

## Unsent messages

`client/src/services/outbox.js`. A message is written to the device (IndexedDB, photo or file included) before it is sent, and removed once the server has it.

- No connection, a server that is starting, too many requests or an expired sign-in: it says "Waiting to send" and goes by itself. It is tried when the connection returns, when the app is opened again on any screen, and in between after 2 to 30 seconds.
- A real refusal, such as no file space left: it says "Not sent", does not hold up later messages, and its menu has the reason, Try again and Delete.
- The app gives each message its final id. The server answers a repeat with the message it already has, so a lost answer never makes a second copy.
- Phones do not let a closed app send, so waiting messages leave the next time it is opened.
- Signing out removes unsent messages from the device. An expired sign-in keeps them for the same person.

## Older messages and where the screen is

`client/src/components/chat/Thread.jsx` draws a conversation and decides where it is scrolled to.

- A conversation opens with its newest 100 messages. The page before that is fetched when the person gets near the top (`?before=<time>`; the answer's `before` says where the next one starts), and what they were reading stays in place. Tapping a quote fetches up to 10 pages to find the original.
- "New messages" is drawn above the first message that arrived since the person last looked, and the conversation opens there. It goes when they answer or leave.
- Someone who is reading further up is not moved by a new message. The round button takes them to the end and counts what arrived.

## Mentions

- Only in channels, and only active members of the company. A direct chat has nobody else to call.
- The app sends who it thinks is mentioned; `server/utils/mentions.js` keeps those who belong there and whose "@name" is in the text, and stores them with the message (`messages.mentions`, migration 23) with the name as it was written.
- A mentioned person gets an alert of their own ("Priya Nair mentioned you in #general") in place of the ordinary one, and an @ in the chat list until they open the channel. An edit changes who is mentioned but sends no second alert.

## Search

- One field finds people, channels and messages. `GET /communication/search?q=&before=` (`server/controllers/chat-search.controller.js`) gives 30 messages at a time, newest first, only from conversations the person is in, without deleted ones or those they deleted for themselves.
- Every word must be in the text, in the file's name or be the start of the sender's name, and at least one in the text or file name. So "ravi photo" finds photos Ravi sent (every photo is named "Photo"), and "ravi" alone finds where Ravi is mentioned.
- A tap opens the conversation at that message. The app asks for everything back to it in one go (`?before=<time>&from=<time>`, 1000 messages per request).
- There is no index for the words. It reads the messages of the person's conversations, which is fine for tens of thousands. Beyond that, add a trigram index on `messages.content` and `file_name`.

## A task from a message

- The owner's rule (2026-12-25): only Owners, Admins and Managers. No employee, also not one who manages a department; they give out work in My work. The server checks it (`server/utils/message-tasks.js`).
- "Make a task" in the message's menu opens a short form in the chat (`client/src/components/chat/MakeTask.jsx`). The message is only a start: every word can be changed, and the message stays as it was. A person it mentions is chosen as who does it. A long message goes into the details whole, with its first sentence as the title.
- A photo can go along as the task's Before photo. It is a copy, because old chat files can be removed.
- `messages.task_id` (migration 38) ties them together, so one message becomes one task, also when two managers tap at once. Everyone in the chat sees "This is now a task"; those who may make tasks here can open it. When the task is deleted, a new one can be made.
- Nothing else of the conversation is shared: the person who gets the task sees only what is in the form.

## Pinned messages

- For what people ask again and again: an address, a phone number, the holiday times. The newest pin shows in one line under the chat's name; a tap shows all of them in full, with "Show in chat" and "Unpin".
- In a channel the Owner, admins and managers pin and unpin. In a direct chat both people do. Up to 10 per chat. Nobody gets an alert.
- `messages.pinned_at` and `pinned_by` (migration 39). A pin goes when its message is deleted, and is left out for someone who deleted the message for themselves. The live event `chat_pins` only says that something changed; each app then asks for the list it may see.

## Groups

- Owners, admins and managers make a group with **New group**: a name and people. Only those in it see it, in the list, in search and in alerts. A manager or the owner who is not in it does not see that it exists.
- Any owner, admin or manager in the group can change its name, add and remove people, and delete it with its messages and files. Everyone can leave, but the last one who can look after it has to add another manager or delete it.
- Someone added later can read what was written before. It does not count as unread for them.
- `chats.type = 'GROUP'` and the table `chat_members` (migration 41). A database trigger takes people out of the groups of a company they leave. `chatMemberIds` in `server/utils/access.js` is the one place that knows who is in a chat. A chat read without its `chat_members` is closed to everyone, so use `findChat`, `WHOLE_CHAT` or `CHAT_PEOPLE`.
- Never put a server from before migration 41 back while there are groups: it shows them to the whole company.

## Project chat

- **Chat** on the page of a project opens its chat, for the people on the project. It is made the first time one of them opens it, so projects that do not need one add nothing to the list. The header of the chat leads back to the project.
- The people are always those of the project, active in the company. Database triggers keep `chat_members` and the name the same (migration 42), so nobody has to be added twice. An owner or manager who is not on the project does not have its chat.
- `chats.type = 'PROJECT'` with `project_id`. Deleting the project deletes its chat and files.

## Voice messages

The microphone takes the place of the send button while nothing is written. Tap, speak, send, or throw it away. `client/src/hooks/useVoice.js` records at 24 kbit/s in what the browser offers (WebM, on iPhones MP4) and stops at 2 minutes, keeping what was said. Leaving the conversation throws the recording away.

It is a file like any other: it goes through the outbox, so it waits for a connection, and counts towards the space of the company. `file_meta` also has `duration` in seconds and `levels`, one digit from 0 to 9 for each bar. The server refuses more than 2 minutes or 2.5 MB. Migration 43 lets the private bucket take sound, and `vercel.json` allows this site the microphone.

Measured in Chromium with a test tone: 5 seconds took 14 to 15 KB, so a minute is about 0.18 MB.

An iPhone too old to play WebM says the message could not be played.

## Shared tasks

"+" beside the message field adds photos and files, or a task. A shared task is a message with `messages.shared_task_id` (migration 44). It is drawn as a card with the title, who does it, the stage and when it is due, always as the task is now: the server adds `shared_task` when messages are read (`server/utils/message-cards.js`), and open chats follow `task_updated` and `task_deleted`.

Anyone can share a task they can see. Everyone in the chat then sees the card, but only who sees the task in My work can open it. The words of the message are the title at that moment, so replies, pins, alerts, the search and a deleted task all have something to show. A shared task cannot be edited in the chat, or made into a task again.

## Announcements

One chat of type `ANNOUNCEMENT` for each company (migration 45; new companies get it with their first chat). It works like the chat of the whole company, but the server takes messages only from the Owner, admins and managers. Everyone reads, reacts and can mute it. Until the first announcement only those who can write see it in the list.

## Polls

The Owner, admins and managers make them, with "+", in any chat of more than two. The words of the message are the question and `messages.poll` holds the 2 to 10 choices. Votes are in `poll_votes` (migration 46), one for each person: `PUT /messages/:id/vote` with `{ option }`, counted from 0, or null to take it back. The answer and the event `poll_votes` carry all votes, so everyone sees the same count at once, and who chose what. A poll cannot be edited, because people may have voted already.

## Mute

- The bell in a chat's header: no alerts and no sound from this chat for 4 hours, for a day, or until it is turned back on. Only for that person; the others are not told.
- Messages still arrive and count as unread, with a grey number in place of the red one. A mention still alerts.
- `chat_reads.muted_until` (migration 40). `alertChat` leaves muted people out. The app's own sound asks `client/src/services/chatMutes.js`, which `GET /communication/unread` fills and the live event `chat_muted` keeps the same on all devices of the person.

## Where the API runs

- Render service `goalstrand-api-sg` (Singapore, free plan) since 2026-12-24. Database: Supabase, also in Singapore. It deploys `main` by itself.
- The app finds it through `VITE_BACKEND_URL` on Vercel, which is read when the app is built. The morning timer for reminders opens it too (migration 20).
- `/api/ready` (one database read) minus `/api/health` (none), median of 8 requests: about 0.8 s from Oregon, about 0.05 s from Singapore.
- **One server for everyone.** Live events only reach people connected to the same server. On 2026-12-24 one phone still ran the old app and used the old server, so typing and messages did not reach the other. Never let the app use two servers side by side.
- So the old service `WorkSpace` (Oregon) has `FORWARD_TO=https://goalstrand-api-sg.onrender.com`: it passes every request and live connection on (`server/src/forward.js`) and does nothing else.
- **Going back to Oregon:** remove `FORWARD_TO` there, set `FORWARD_TO=https://workspace-4cr6.onrender.com` on the Singapore service, then set `VITE_BACKEND_URL` to the Oregon address, rebuild the app and schedule the timer with that address.

## What keeps chat live

- An open app loads the newest version when someone comes back to it, unless they have typed something, or have a form or file picker open (`useAppUpdate.js`, `/version.json`).
- When a network blocks WebSocket, the app uses plain requests for the live connection (`tryAllTransports`).
- When the live connection is down for 3 seconds, the chat says so and asks for new messages every 4 seconds (`useLostConnection.js`).
- A dead connection is noticed within 18 seconds. The server log shows `live_connected` and `live_disconnected` for each person.
