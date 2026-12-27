# Goals

A goal is a name, a number, a time and an owner. There is nothing to set up first. (Cycles, from phase 3, are no longer in the app. A goal made in one uses its dates until it gets dates of its own; the API still has them.)

## Three kinds

| Kind | Example | Where the number comes from |
|---|---|---|
| Reach a number | Sales of ₹3,00,000 | `ENTRIES` amounts people add, `TASKS_DONE` finished tasks, `SALES` prices of finished work (docs/prices.md), `CHECKIN` somebody types the total |
| Keep a level | 90% on time, at most 2 complaints | `ON_TIME`, `FIRST_TIME`, `HAPPY`, `COMPLAINTS`, or `CHECKIN` |
| Finish something | Open the second branch | `WORK` its linked projects and tasks, or `CHECKIN` done or not |

- A task counts on the day it was approved, for the person who did it. On time and right the first time mean the same as in Reports. A word can limit it to tasks with that word in the name.
- Whose tasks count follows the goal: everyone's, the department's people of now, or the owner's.
- A percentage of nothing is not 0%. It is "Nothing yet", and it does not count for or against the goal.

## Time

A goal repeats every week (from Monday), month or quarter, or runs once between two dates. A repeating goal starts again from zero, and the last six periods are kept under "Before". A changed target does not change what was asked in earlier periods (`key_results.past_targets`).

## The formula

    should be there by today = target x working days gone / all working days
    needed per day           = what is missing / working days left, today included

    today's target    = what was missing this morning / working days left, today included

Today's target is for numbers that come in day by day (amounts and finished tasks). It does not get smaller while people add to it, and a day off has none. It is on Home: the whole goal for whoever runs the company, their own part for everyone else. The day page and the evening alert show it too (`docs/day-summary.md`).

Working days leave out the weekly days off (leave rules) and holidays. Today does not count as gone, so nobody is behind in the morning. In its first period a repeating goal is held only to the days since it was made.

- **Reach**: 90% or more of what should be there is on track, 70% a little off, less is off track. After the end only reaching it counts.
- **Keep**: inside the line is on track, within a tenth of it a little off, else off track.
- **Done or not**: on track until 80% of the time is gone, then a little off.
- A goal with several numbers is as healthy as its weakest one. Its percentage is the average by weight. The owner can set the health by hand.

## People

- A number of amounts or finished tasks can be split. Everyone in the split may add amounts; a part (target) is optional.
- An amount can be for a day in the running period, or up to seven days back. It can be negative, to correct. Whoever added it, the goal's owner and those who manage the goal can take it back while that time runs.
- Everyone in the company can open every goal and see its total, except goals about money: a number in ₹, $, € or £, or `SALES`. Those are for Managers and above; the Owner chooses (`GOALS_MONEY`). Whoever owns or manages the goal always sees it.
- Someone with a part in a money goal sees that part as if it were the whole goal, on every screen, and never the total. To everyone else it does not exist; a task linked to it says "A money goal" where it can be changed and nothing elsewhere. The server cuts it (`server/utils/goal-view.js`); every new place that shows a goal must go through `goalViewer` or `goalNames`.
- What each person added is seen by the goal's owner and those who manage it. Everyone else sees their own.

## Code

`supabase/migrations/20261227000052_p32_goal_numbers.sql` (`goal_shares`, `goal_entries`, `goal_numbers()`), `server/utils/goal-math.js` (the formula, pure), `server/utils/goal-numbers.js` (reads and applies it), `server/controllers/okr.controller.js`, `client/src/utils/okr.js` (words), `client/src/components/okr/`.

**Order of release:** apply the migration before the server that uses it.
