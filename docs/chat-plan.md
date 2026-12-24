# Chat: improvement plan

Agreed order (2026-12-24). Each step is built, tested and released on its own.

| Step | What | Status |
|---|---|---|
| 1. Speed | Fewer steps per message, instant opening, better typing display | Live 2026-12-24 |
| 1. Speed | Move the API server from Oregon to Singapore, where the database is | Live 2026-12-24 |
| 2. Basics | Phone alerts for messages, photos and files, delivered and seen, replies, edit and delete, retry, older messages, press and hold for reactions, "new messages" line | Next |
| 3. Team | @mentions, a chat per project, message to task, share a task or goal | After 2 |
| Later | Own groups, search, pins, mute, announcements channel, voice messages, last seen, link previews, polls, calls | When asked for |

Keeping the server awake needs a paid Render plan, so it is the owner's decision.

## Step 1: what changed

- **Sending** saves the message and checks the other person's membership at the same time, and takes the sender from the signed-in profile. Four waits for the database instead of six for a direct message.
- **Opening** a conversation again shows it at once from memory (`client/src/services/chatMemory.js`, emptied on sign-out), then catches up. The first time after starting, phones show what they kept from last time.
- **Unsent messages** stay visible when the conversation refreshes or is left and opened again, until the app is closed. Messages leave one after the other, so fast typing keeps its order.
- **Typing** (`client/src/hooks/useTyping.js`) also shows in the conversation list, and clears after 5 seconds without a sign of life. Who hears it is decided in `typingRooms` in `server/src/socket.js`: the company for a channel, only the other person for a direct chat.

## Measured

Two browsers and the real chat server code, with an artificial delay on each database call. Time from pressing Enter until the other person sees the message, median of 7:

| | Database 170 ms away (like today) | Database 4 ms away (like one region) |
|---|---|---|
| Before | 1285 ms | not measured |
| After | 781 ms | 71 ms |

A real message in the live log took 1352 ms, which matches the "before" figure. These leave out the time between the phone and the server.

## Where the API runs

- Render service `goalstrand-api-sg` (Singapore, free plan) since 2026-12-24. Database: Supabase, also in Singapore. It deploys `main` by itself.
- The app finds it through `VITE_BACKEND_URL` on Vercel, which is read when the app is built. The morning timer for reminders opens it too (migration 20).
- `/api/ready` (one database read) minus `/api/health` (none), median of 8 requests: about 0.8 s from Oregon, about 0.05 s from Singapore.
- **Going back:** set `VITE_BACKEND_URL` to `https://workspace-4cr6.onrender.com`, rebuild the app, and schedule the timer with that address. The old service `WorkSpace` in Oregon keeps running for this until the owner removes it.
