# Deadline reminders

The person a task is assigned to gets a notification, and a phone alert when they turned alerts on:

- the day before the task is due;
- once, when it becomes late.

On a day the company is closed (docs/holidays.md) nobody hears that a task is late. That waits for the next open day, or
for the third day at the latest.

They go out from 9:00 India time. Several tasks of the same kind become one notification.

No reminder for tasks that are done or in review, for people who left the company, for suspended companies, or for
tasks that were already more than 3 days late. Moving a deadline allows a new reminder for the new day.

## How it runs

1. A timer in the database (`cron.job`, `wake-api-for-reminders`) opens `/api/health` at 9:00 and 9:10. The free server
   sleeps when nobody uses the app, and this wakes it.
2. The server runs `server/jobs/deadline-reminders.js` when it starts and every 5 minutes. Between 9:00 and 20:00 India
   time it sends what is due.
3. Each reminder is first written to `task_reminders`. Its unique key makes sure it is sent once.

If the server address changes, change it in the timer too:

    select cron.schedule('wake-api-for-reminders', '30,40 3 * * *',
      $$ select net.http_get(url := 'https://NEW-ADDRESS/api/health', timeout_milliseconds := 90000) $$);

The hours are constants at the top of the job, the time zone is in `server/utils/clock.js`. A time zone per company would need a new column.

Needs `supabase/migrations/20261225000018_p7_deadline_reminders.sql`. It was applied to the live
database on 2026-12-24. In a new environment, apply it before deploying the server.
