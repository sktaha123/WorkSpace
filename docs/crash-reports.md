# Crash reports

When a screen crashes, or a click runs into a mistake in the code, the app sends the kind of error, the place in our files and the first part of the address (`client/src/services/crashes.js`). At most 3 each time the app is opened, and never for a lost connection.

The server (`server/utils/crash-report.js`) takes out quoted text, email addresses, web addresses and long numbers before anything is stored, and shortens `/projects/3f2a…` to `/projects`. No person, company or internet address is kept. The table is `app_errors`: one row per problem, with a count.

Super Admins get a notice for a new problem, at most one an hour, and see the list in the admin console under "Problems". "Fixed" removes one; it comes back when it happens again. A problem that did not happen for 30 days is removed when a new one arrives. At most 300 are kept, because anyone can send a report.

The places point into the built files. To find the code, build the same commit with `npx vite build --sourcemap` and look the position up in the map.
