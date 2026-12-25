# Calendar

`/calendar` shows one month: tasks and projects on their due day, approved leave, and
holidays (docs/holidays.md). Choosing a day lists what is on it.

It shows nothing a person could not open elsewhere. Company managers see everyone's. An employee sees their own tasks,
projects and leave, and a department manager also those of their people. For leave it gives the name and the days, not
the type or the reason. Requests still waiting are left out.

The page reads `GET /api/companies/:companyId/calendar?month=YYYY-MM` (`server/controllers/calendar.controller.js`).
A repeating task shows once it has been made (docs/repeating-tasks.md), so later ones are not there yet.
