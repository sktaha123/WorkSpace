# The day, on one screen

`/dashboard/day` (Reports > Today) is for owners, admins and managers. From 17:00 their Home links to it.

| Part | What it counts |
| --- | --- |
| Goals today | What today asks for and what came in, for goals of the whole company, with each person's part (docs/goals.md). Only for today |
| Finished | Tasks approved that day, and tasks sent that day that still wait for approval. With the newest After photo |
| Not finished | Not completed and not sent, and due by today, or stuck. "Move to tomorrow" changes the due date, and the person is told |
| Who was in | Active members: marked present, on approved leave, or not marked |
| Work for customers | One line for each customer. A tap opens their day (docs/site-diary.md) |
| What customers said | Their answers that day (docs/work-receipts.md) |
| Tomorrow | Open tasks due tomorrow, and who is on leave |

You can look back 30 days. An earlier day shows what was finished, who was in and what customers said. What was still
open on that day is not recorded, so it is not shown.

"Share on WhatsApp" opens WhatsApp with the day as text. The person chooses who gets it; nothing is sent by itself.

## The evening alert

Owners and admins get one notification between 19:00 and 22:00 India time, and a phone alert when they turned alerts
on. It starts with the first goal of the company that asked
something of today, and says who is behind with it. A company where nobody was in and nothing was finished or added gets none, so days off stay quiet. On a holiday
(docs/holidays.md) the page, the alert and the WhatsApp message say so.
`companies.day_summary_on` (migration 32) makes sure a day is told once. `server/jobs/company-alerts.js` sends this and
the Monday summary (docs/weekly-summary.md), and `server/utils/day-summary.js` counts.

The server must be awake at 19:00. Migration 30 does that on the free plan.
