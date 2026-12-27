# Own work steps and task details

Settings, Work and prices. Changed by whoever has `WORK_SETUP` (usually admins). Rules: `server/config/work.js`, and the same for the screens in `client/src/utils/work.js`.

## Steps
`companies.stages` is a list of `{ id, name, kind }`, or null for the usual four. `kind` is one of the four statuses. **The status decides everything** (who may move it, approval, goals, reports); a step only says more about where the work is.

- At least one step of every kind, one for checking, twelve in all. Several finished steps are allowed, such as Ready and Paid.
- `tasks.stage` counts only while its kind is the task's status. Otherwise the task is at the first step of its status. So code that changes only the status keeps working, and a step that is removed leaves no task without a place.
- `PATCH /tasks/:id/status` takes `stage` instead of `status`. Finished work is moved on (to Paid) only by whoever may edit or approve it.

## Details
`companies.task_fields` is a list of up to ten `{ id, name, type, required, options }`. Answers are in `tasks.details` by id.

- Types: words, a number, an amount of money, a date, one of a list, yes or no.
- "Must be filled in" holds the work back when it is sent, not when it is given out: often only the person on the spot knows.
- The person doing the work fills them in until it is sent. After that, whoever may edit the task.
- Answers to a detail that was removed stay in the database and are not shown.
- Colleagues who only see a task inside a project do not get its details.
