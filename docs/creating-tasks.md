# Creating a task

Owners, admins and managers give tasks to anyone. A department manager gives them to their own people. Employees
cannot create tasks, only steps inside a task they have. The server checks this (`requireLead`), and the database
refuses tasks written from outside it.

The form asks what someone says when they hand out work: **what, who, when, for which customer, and with a photo or
not**. Only what and who are required. The rest is under "More details".

- **Customer** (`tasks.customer`, up to 80 letters) shows where the project would, and fills in the page the customer
  gets later (docs/work-receipts.md). A repeating task passes it on.
- **Project** is optional. A task without one is in My work, on Home and in Reports for the whole company, but not in
  a project's numbers. A department manager can add to a project only when they belong to it.
- **The person who does it cannot change the title, the details or the goal** unless "Change the title and details"
  is ticked. Tasks from before 25 December 2026 keep what they were made with, where it was ticked by default.
