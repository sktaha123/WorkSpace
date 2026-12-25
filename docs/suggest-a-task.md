# Suggest a task

Employees cannot create tasks (docs/creating-tasks.md), but they see what needs doing first. On Home they write it down
in one line, with a photo, a customer and a note if they want. It is not a task until someone accepts it.

- **Who decides**: owners, admins and managers for everyone, and a department manager for their own people. It is on
  their Home. The person's department manager gets the alert, or the Owner when there is none.
- **Accept** opens the normal task form, filled in, with the person who suggested it as the one who does it. Nothing is
  saved until the form is. The photo becomes the task's Before photo.
- **No** may carry a reason. The photo is deleted, and the person is told.
- A suggestion is decided once. If two people decide together, the second is told so. If the task cannot be made, the
  suggestion waits again.
- Up to 10 can wait per person. Until it is decided, they can take one back. They see the answers for 14 days.

Code: `task_suggestions` (migration 33), `server/controllers/suggestion.controller.js`, `server/utils/suggestions.js`,
`createTask` with `suggestionId`, `client/src/components/home/Suggestions.jsx`, `components/tasks/SuggestTask.jsx`.
