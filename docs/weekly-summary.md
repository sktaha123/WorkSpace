# Weekly summary

Owners, admins and managers get one notification on Monday, and a phone alert when they turned alerts on. It opens
**Reports > Weekly summary** (`/dashboard/week`), which can be opened on any day.

| Part | What it counts |
| --- | --- |
| Goals behind | Active goals of the running cycle that are At risk or Off track. The health is the one the database computes (migration 14), as everywhere else |
| Up or down points | Progress now against progress at the start of last week, from the check-ins |
| Late tasks | Not completed and due before today, work in review included, by the person they are assigned to |
| Finished last week | Completed from Monday to Sunday, dated by the approval, else by the last change. Reports dates them the same way |
| Due this week | Not completed and due from today until Sunday |

Days are India days (`server/utils/clock.js`). "Late" and the goals are always as of now; only "finished" is about last week.

## How it runs

1. The timer that wakes the server for the deadline reminders (docs/deadline-reminders.md) serves this too.
2. `server/jobs/company-alerts.js` runs at the same moments and sends between 9:00 and 20:00 on Mondays.
3. `companies.weekly_summary_on` (migration 24) remembers the Monday, so a company is told once.

Suspended companies, and companies without goals or tasks to tell about, get nothing.
