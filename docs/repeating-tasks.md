# Repeating tasks

Whoever may create tasks can let one repeat: every week on chosen days (all seven means every day), or every month on
the day of the first due date. A month without that day uses its last day.

- The first task is made at once. Each next one appears at 9:00, up to six days before it is due, but never before the
  day after the previous one was due. So a daily task appears on its own day.
- It comes back whether or not the previous one was finished. That one stays, and is late.
- It takes over the steps of the previous task, not ticked, and the rule that all must be ticked (docs/checklists.md).
- Days that pass while the server is down, or while the repeat is paused, are skipped, not made up for.
- A task of several days a week is left out on a day the company is closed (docs/holidays.md). One that comes once a
  week or once a month still comes, because it would be missed for long.
- When the person has left the company, the repeat pauses, and whoever set it up is told (else the company's managers).
- A goal that was archived, or whose cycle has closed, is left out of new tasks.

**My work > Repeating** lists them. Changes count for the tasks still to come. Company managers see all of them, a
department manager those they made. Deleting one task does not end the repeat, and ending the repeat deletes no task.

## How it runs

`task_repeats` (migration 25) holds what repeats and when: `next_due` is the due day of the next task, `next_on` the day
it appears. `server/jobs/repeating-tasks.js` runs with the deadline reminders (docs/deadline-reminders.md), between 9:00
and 20:00 India time. The unique key on `tasks (repeat_id, repeat_on)` makes sure no day is made twice.
The days are worked out in `server/utils/repeats.js`.
