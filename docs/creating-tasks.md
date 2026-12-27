# Creating a task

Owners, admins and managers give tasks to anyone. A department manager gives them to their own people. Employees
cannot create tasks, only steps inside a task they have, but they can suggest one (docs/suggest-a-task.md). The Owner can keep it to fewer people
(docs/permissions.md). The server checks this, and the database refuses tasks written from outside it.

A manager can also make one from a chat message (docs/chat-plan.md).

The form asks what someone says when they hand out work: **what, who, when, for which customer, and with a photo or
not**. Only what and who are required. The rest is under "More details".

- **Customer** (`tasks.customer`, up to 80 letters) shows where the project would, and fills in the page the customer
  gets later (docs/work-receipts.md). A repeating task passes it on.
- **Steps to tick off** are optional too, written here or taken from a checklist (docs/checklists.md).
- **Project** is optional. A task without one is in My work, on Home and in Reports for the whole company, but not in
  a project's numbers. A department manager can add to a project only when they belong to it.
- **Edit** (`EditTask.jsx`) is for whoever gives out work to this person, until it is done. Work sent for review keeps its
  person and photo rule until it is decided. A repeating task changes only this once; the rest is under Repeating.
- **Whoever has the task is told** when someone else changes its title, date, customer, description or photo rule,
  gives it to them, or gives it to another person.
- **The person who does it cannot change the title, the details or the goal** unless "Change the title and details"
  is ticked. Tasks from before 25 December 2026 keep what they were made with, where it was ticked by default.
