# Pay and bonuses

What everyone earned in a month, worked out from rules the owner sets. The app moves no money: the owner pays, and marks the month as paid.

## Who sees it
**Only an owner sees everyone's, and each person sees their own.** Admins and managers do not. This is fixed in the routes and is not a permission, so no setting can open it. Changes are not announced to open apps, the message "marked as paid" has no amount, and pay is not kept on the phone for offline use. The owner's download has the months that were paid.

## Rules (`pay_rules`)
| Kind | Counts |
|---|---|
| `MONTH` | a salary, shared by calendar days when it starts, changes or ends within a month |
| `DAY` | days marked present in Attendance |
| `PERCENT` | of the prices on their finished tasks (`ALL`, or one `SERVICE`), or of the amounts they added to a `GOAL` |
| `TASK` | an amount for each finished task, those with a word in the name, or each time a service was done |
| `PIECE` | an amount for each of a thing (`item_id`: a shirt, a delivery, an hour) in the [daily count](daily-count.md), once it is checked |
| `OVER` | more for each one above `over_count`, counted in a `DAY` or a `MONTH` (`per`) |
| `TARGET` | a bonus when the count of a day or a month reaches `over_count` |
| `OFFDAY` | on top, for a day marked present on which the company is closed (Sunday, Saturday if it is off, holidays) |
| `FULL` | a bonus for `over_count` or more days marked present in a month |
| `ALLOWANCE` | a fixed amount with a name (`task_word`), each month like a salary or for each day present (`per`) |
| `ON_TIME` | each finished task sent on its last day or before |
| `HAPPY` | each task for which the customer answered that it is good, on the day of the first such answer |
| `GOAL` | a bonus for each period in which the goal was reached; `own_part`: when their own part of a split goal was |

- Different kinds add up. **Of one kind only one rule counts** for the same day, line of work or goal: their own before the one for everyone, then the more exact, then the newest.
- **Steps add up**: `OVER`, `TARGET` and `FULL` rules with different numbers all count (1 more above 500, another 1 above 1000). Somebody's own steps for a thing take the place of all those for everyone.
- Allowances with different names add up; with the same name somebody's own replaces the one for everyone.
- Hours, overtime, kilometres and night shifts are things in the daily count too: attendance knows days, not hours.
- A rule for everyone leaves the owner out. A bonus for everyone on a department's or a person's goal goes to the people whose goal it is.
- Work counts for whoever it is assigned to, on the day it was approved (`reviewed_at`).
- Something to reach pays as soon as it is reached. A level to keep pays only when its period is over. The bonus belongs to the month in which the period ends.
- Leave and absence take nothing off a salary. Use a day rate, or a deduction.

## Months that are over
- A rule starts or changes this month at the earliest. A change ends the old rule and starts a new one, so earlier months keep the old amount.
- "Mark as paid" stores the lines and the total in `pay_months`. From then on nothing changes them: not a rule, a price or a task. The tasks in them are never paid again in another month, also when they are opened and finished once more.
- A month that is not marked is still worked out from the work as it is now. Marked by mistake: it can be opened again.
- Marking sends the total that was on the screen. If it is no longer right, nothing is saved and the owner looks again.

## Extras and advances (`pay_extras`)
An amount with a note on a day. Below zero it is an advance or a deduction. It cannot be added to or removed from a month that is paid.

## Somebody leaves
Their own rules end that day, and a salary or monthly allowance for everyone becomes one of their own that ends that day (`endPay`). Their last month stays on the owner's list. Accounts that are deleted or closed go another way, so check the last month by hand then. Somebody who comes back needs new rules of their own.

The sums are in `server/utils/pay-math.js`, the reading in `server/utils/pay.js`, the words in `client/src/utils/pay.js`. This is not payroll: no tax, no provident fund, no payslips for the law.
