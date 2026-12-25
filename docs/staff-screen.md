# The staff screen and "I'm stuck"

Agreed with the owner on 2026-12-25.

## Staff screen

On a phone, people who only do the work get a Home of their own: one task with two big buttons, then the rest of today.
That is every Employee who does not manage a department (`EmployeeHome.jsx` decides, `components/phone/StaffHome.jsx` shows).
Department managers, and everyone on a computer, keep the usual Home.

- Steps that must all be ticked are on the screen with large boxes, and Done waits for them (docs/checklists.md).
- Order: the same as "Do next" (`homeData.js`), most urgent first. A stuck task steps aside so the next one comes up.
- "Today" is work due today or late. The rest is behind one line, "2 for later". With nothing due, the next task is shown.
- Tapping another task puts it on top.
- The button reads "Done, take photo" and opens the camera when the task asks for a photo, otherwise "Done". Both send the
  work to be checked, by the same rules as on My work.
- Three tabs with their names: Today, Chat, Menu. My work, Projects and Goals are in the Menu.

## "I'm stuck"

- Only the person doing the task can say it, on work that is not finished or in review. Also on My work and on a computer.
- One tap on a reason sends it. "Something else" needs a few words, up to 200 characters.
- Told at once, in the inbox and as a phone alert: the manager of the person's department and whoever gave the task.
  When neither can be told, the Owner. Changing the reason does not alert again.
- Everyone who manages the person sees it on Home, with "Change date" and "Message".
- It ends when the person taps "I can continue", or when the work is sent for review, finished or given to someone else.
  The database does the second part (`trg_clear_stuck`), because many paths change a task.
- The due date never changes by itself.

| What | Where |
|---|---|
| Data | `tasks.stuck_reason`, `stuck_note`, `stuck_at` (migration 27) |
| API | `PUT` and `DELETE /api/companies/:companyId/tasks/:taskId/stuck` (`server/controllers/stuck.controller.js`) |
| Reasons | `client/src/utils/stuck.js`, the controller and the CHECK in the migration must match |

What someone wrote is private: other employees do not get it with a project, and it is left out of live updates.
- It can be read in Hindi (docs/languages.md).
