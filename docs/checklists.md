# Checklists

A job that is done often has the same steps every time. Whoever may give out tasks writes them once and puts them on
any task. The person doing it ticks them off, and whoever checks the work sees when.

- **Writing one**: in a new task, write the steps and tick "Save for next time", or open My work > Checklists. A pasted
  list becomes one step per line. Up to 30 steps in a list, 100 lists in a company.
- **Ready to use**: twenty-four lists come with the app (`client/src/utils/readyChecklists.js`), four for each kind of
  workplace and four each for salons and real estate. Opening one in Checklists fills the form, and it belongs to the company once saved. A new task offers
  those of the company's own workplace (docs/company-levels.md). Nothing is added to a company by itself.
- **A task gets its own copy.** Changing or deleting a checklist changes no task. A repeating task takes over the steps
  of the one before it, not ticked (docs/repeating-tasks.md).
- **All steps must be ticked** is on for a new task with steps, and can be turned off there or under Edit. Then the work
  cannot be sent, with a photo or without, until every step is ticked. The server checks it. Like the photo rule, it
  does not hold back someone who may mark the task done outright.
- With that rule, ticking the last step does not send the work: the person presses Done. Without it, the last tick sends
  it, as before.
- Once the work is sent, the person who did it can no longer change the ticks. When it is sent back, they can.
- They cannot remove or reword a step someone else wrote. They can add their own.
- On a phone the steps are on the staff screen, under the task to do now (docs/staff-screen.md).
- **Reviews** shows every step with the time it was ticked. Steps closed because a manager marked the task done have no time.
- Every manager may change any checklist. A department manager uses all of them, but changes only their own.

Code: `checklists`, `subtasks.done_at` and `done_by` (migration 35), `tasks.permissions.requires_steps`,
`server/utils/steps.js`, `server/controllers/checklist.controller.js`, `client/src/components/tasks/Checklists.jsx`,
`NewSteps.jsx`, `StepsEditor.jsx`, `StepRows.jsx`, and `Steps` in `components/home/StaffHome.jsx`.
The column `tasks.checklists` is older and not used.
