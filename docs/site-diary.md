# One customer's day

Reports > Today lists the customers someone worked for ("Work for customers"). A tap opens
`/dashboard/day/customer?day=&customer=`: who worked, what was finished with its photos, what is stuck and what is not
finished. For owners, admins and managers, up to 30 days back. Nobody writes it.

- **A customer** is the name on the task (docs/customers.md). "sharma  clinic" and "Sharma Clinic" are the same one. Tasks without a name
  are not here.
- **Finished** work counts on the day it was sent, also when it was approved the next day. That is the day the work was
  done. Reports > Today counts approved work on the day it was approved, so the two can differ.
- **Not finished**: today, what is due by today or stuck. For an earlier day only what the app knows: work with a photo or
  a ticked step from that day, and work that got stuck then and still is.
- **Who worked** comes from photos, ticked steps and sent work, with the first and the last of those times. It is not
  attendance.

## The page for the customer

"Send to customer" makes `/d/<token>`, which opens without an account. It holds the approved tasks and photos that were
chosen, who did them, and a message. Work that is stuck, open or not approved cannot be put on it.

It works for 90 days and can be turned off. A new one for the same customer and day turns off the old one. Titles and
names stay as they were when it was sent, and its photos can no longer be removed from the task. `?preview=1` does not
count as opened. The customer cannot answer here: a page for one task does that (docs/work-receipts.md).

Table `day_pages` (migration 36), `server/utils/site-diary.js`, `server/controllers/day-page.controller.js`,
`client/src/pages/CustomerDay.jsx` and `DayPage.jsx`.
