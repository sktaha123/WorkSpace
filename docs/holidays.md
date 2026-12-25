# Holidays

The days a company is closed. An Owner marks them on the Leave page, one day or up to 31 in a row. Everyone sees them.

On such a day:

- nobody has to mark present. Home says "Closed today" with the name, and people who are not in read "Day off" instead of
  "Not marked". Whoever works anyway can still mark it, and the Owner can still mark others;
- leave is not used up. This also counts for leave that was approved before, because used days are counted each time;
- alerts that a task is late wait (docs/deadline-reminders.md), and a task that repeats on several days a week is left
  out (docs/repeating-tasks.md). Tasks that were made already stay.

The day before, Home says "Closed tomorrow". The calendar shows holidays in their month.

The form offers the four Indian holidays that have the same date every year. All others move, so the app does not guess
them. Sundays and Saturdays off are not holidays: the leave rules know them (docs/leave-balance.md).

| What | Where |
|---|---|
| Table | `holidays` (migration 37), one row for each day |
| API | `/api/companies/:companyId/attendance/holidays`: GET for everyone, POST `{ name, day, lastDay }` and DELETE `?from=&to=` for the Owner |
| Reading | `server/utils/holidays.js`, `client/src/utils/holidays.js` |
| Screen | `client/src/components/leave/Holidays.jsx` |
