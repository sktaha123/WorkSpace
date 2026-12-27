# Daily count

How much was made or done each day, for people who are paid by number (`PIECE`, `OVER` and `TARGET` in [pay.md](pay.md)). It shows no amounts of money.

- **What can be counted** (`pay_items`) comes from the pay rules: a rule for "Shirt" makes "Shirt". A thing no rule uses any more is no longer offered after 31 days; what was written stays.
- **Everyone writes their own**, for the things they are paid for. It counts for pay only after someone else checked it. The owner's own counts at once.
- **Whoever has "Write down and check the daily count"** (`COUNTS_CHECK`, usually department managers for their own people) writes for others, which counts at once, and checks what people wrote. As with all decisions, never their own and never for someone on their step or above.
- A check may change the number, for instance to leave out bad pieces. What the person wrote (`said`) stays to be seen by both, and they get a message. For the same reason nobody deletes what somebody wrote about themself: 0 means that none of it counts.
- "All are right" sends the numbers that were on the screen. If one changed meanwhile, nothing is saved.
- Up to 31 days back. A month that is paid for that person is closed.
- The first unchecked number of somebody sends one message to those who can check it, not one for each.
- The Daily count is in the menu only for people paid by number and, once there is something to count, for whoever checks it (`counts` on the company of a membership, `markPay`).

Server: `controllers/count.controller.js`, routes `/counts`. Screen: `pages/DailyCount.jsx`, `components/counts`.
