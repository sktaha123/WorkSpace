# Finding things

So that a new person knows what can be done and where.

- **One list** (`client/src/utils/places.js`) holds every place, what it is for in one line, what can be done there, and the
  other words people use for it. The side menu, the phone's Menu, "What you can do", the search and the tour read it
  through `usePlaces`, which leaves out what this person or company does not have. The server still checks everything.
- **Groups**, the same on phones and computers: Work, Team, Time and pay, Goals and results. Settings stands apart.
- **What you can do** (`/guide`): every place with its actions. An action opens the form or the section itself; when it
  cannot, `how` says where to tap. New owners see five things to set first. It is a list of places, not a help text.
- **Search** (there, and Ctrl K or the magnifier): everyday words such as "salary" or "holiday" find the action.
- **Settings > On other pages** links what a company decides once but sets elsewhere (`setting: true`).

A new screen or action gets an entry in `places.js`. To open a form from a link, send `state: { create: true }` or
`state: { open: 'name' }` and handle it with `hooks/useAsked.js`.
