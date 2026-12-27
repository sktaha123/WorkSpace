# Who may do what

Settings, **Permissions**. Everyone who can open Settings sees it, only the Owner changes it.

Each permission belongs to a role and everyone above it: Employee, department manager, Manager, Admin, Owner. A
department manager is an Employee with a position, so theirs always covers only the people of their own department.

| Permission | Usually | The Owner can choose |
| --- | --- | --- |
| Mark someone else present (last 7 days) | Owner | down to department managers |
| See everyone's attendance and leave | department managers | up to Owner only |
| Approve or decline leave | department managers | up to Owner only |
| Write down and check the daily count (docs/daily-count.md) | department managers | up to Owner only |
| Set how many leave days people get | Owner | also Admins |
| Add and remove holidays | Owner | down to Managers |
| Give out tasks, approve finished work, delete tasks, send work to customers | department managers | up to Owner only |
| See and change the customer list | Managers | up to Owner only |
| See the customer's phone and address, on tasks they can open | everyone | up to Owner only |
| See the price list, and prices on tasks they can open | everyone | up to Owner only |
| Change prices, work steps and task details | admins | Managers to Owner only |
| Create and change projects | Managers | up to Owner only |
| Delete projects | Admins | down to Managers |
| Set company goals and cycles | Admins | down to Managers |
| See goals about money (docs/goals.md) | Managers | up to Owner only, or everyone |
| See reports and summaries | Managers | up to Owner only |
| Announcements, chat groups | Managers | up to Owner only |
| Pin messages and make polls | Managers | also everyone |
| Invite people, change roles, departments, company profile, clear chat files | Admins | also Owner only |

## Always the same

- **Nobody approves their own work or leave**, except the Owner.
- **Nobody decides about someone on their own step or above.** A Manager does not approve another Manager's leave. The
  one exception: whoever gave someone a task may also approve that task.
- **Whoever has the work is the worker**, also when they are a Manager. They cannot drop the photo rule, move the date
  or delete the task, unless they gave it to themselves.
- **Approved work stays approved.** Only someone who may approve it reopens it or changes its steps.
- Employees see their own work and never create tasks. Private chats stay private.
- Only the Owner changes permissions, hands over the company, downloads its data or closes it.
- The platform's own admin (`system_role`) counts for nothing inside a company. Only the role there does.

## In the code

- `companies.permissions` holds only what differs from usual (migration 51). An unknown or impossible value counts as
  usual.
- `server/config/permissions.js` is the list. `client/src/utils/permissions.js` has the same one with the words;
  `server/test/permissions.test.js` fails when they differ.
- Routes: `allow(KEY)` for the whole company, `allowLead(KEY)` when a department manager may also pass. The controller
  then checks the person with `canFor(req, KEY, userId)` or the task with `canForTask`.
- Screens: `may(KEY)` and `mayAll(KEY)` from `usePermissions`. Tasks carry `rights`, reviews and leave `can_decide`, so
  a screen never works out a rule about one person itself.
- A new permission goes in both lists. It needs no migration.
