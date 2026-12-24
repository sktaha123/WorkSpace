# Editing, deleting and correcting

No database change. All routes are under `/api/companies/:companyId`.

| Route | Who | Rules |
|---|---|---|
| `PATCH /projects/:id` | Owner, Admin, Manager | Changes only the fields sent. `due_date` and the older `deadline` column change together. |
| `DELETE /projects/:id` | Owner, Admin | The database deletes the project's tasks, comments, file records and member list with it. Cannot be undone. |
| `PATCH /departments/:id` | Owner, Admin | A new manager joins the department; the earlier one stays as a member. Company roles do not change. |
| `DELETE /departments/:id` | Owner, Admin | Refused (409) while goals belong to it, because a goal cannot change department. Its people stay in the company without a department. |
| `DELETE /attendance/leaves/:id` | The person who asked | Only while the request is waiting. The row is deleted. |
| `POST /attendance/missed-days` | Owner | `{ userId, date }`. Only today and the 7 days before it (UTC days). Never replaces a record. The person gets a notification. |
| `DELETE /attendance/missed-days/:id` | Owner | Only a day added by hand, in the same 7 days. |

## Days added by hand

An attendance record with no `clock_in` was added by hand. The hours are unknown, so none are stored, and the job
that closes open days skips these records. The table does not store who added the day; that would need a new column.

## Attendance page

The server returns the newest 200 records when no dates are given, so the page also asks for the month on screen.
The CSV export holds everything loaded: the newest records and that month.
