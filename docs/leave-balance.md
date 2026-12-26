# Leave balance

How many days of leave each person has left this year. Rules agreed with the owner on 2026-12-25:

- An Owner sets the days per year for each type (Leave > Days left > Leave rules). A type without a number has no limit.
- The leave year starts on 1 January or 1 April. Everyone starts again that day, and unused days do not carry over.
- Sundays never use up leave. Saturdays neither, when the Owner says so. Days the company is
  closed never do (docs/holidays.md).
- Asking for more than is left is allowed. The person is warned, and whoever decides sees by how much it is too many.
- Someone who joins during the year gets the full number. An Owner can give one person different numbers, which stay
  until they are changed.
- Only approved leave counts as used. Waiting requests are shown apart.

Until an Owner saves the rules, nothing is limited and every calendar day counts, except holidays.

Everyone sees their own balance. Company managers see everyone's, department managers their people's. Owners do not ask
for leave in the app, so they have no balance. Maternity leave shows in a balance once it is used or asked for.

| What | Where |
|---|---|
| Rules and different numbers | `leave_rules`, `leave_allowances` (migration 26) |
| Counting | `server/utils/leave.js`. Nothing that is used is stored: it is counted from `leaves` each time, so changing the rules or a request is right at once |
| API | `/api/companies/:companyId/attendance/`: `leave-balances`, `leaves/preview`, `leave-rules`, `leave-allowances/:userId` |
| Screens | `client/src/components/leave/`, on the Leave page |

A leave over New Year counts in both years, each day in its own. "Today" is the day in India, like deadlines.
