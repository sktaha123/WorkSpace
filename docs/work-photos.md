# Photos of the work

A task can hold up to 5 photos, marked Before or After. A task that asks for a photo cannot be sent for review
without an After photo.

- **Taken in the app.** `components/photos/Camera.jsx` opens the camera inside the page, so a photo is new when it
  arrives. When the camera is blocked (a refused permission, or a browser inside another app) the phone's own camera
  is offered. That photo, and any file chosen on a computer, is marked "Not taken in the app".
- **The time.** Each photo is sent the moment it is taken, with its age in milliseconds from a clock that changing
  the phone's time does not move. If it is under 2 minutes old the server saves its own time minus that age
  (`time_known`). An older one, sent after a while without internet, shows "Phone time" to the manager.
- **This is evidence, not proof.** Someone can photograph a picture, or change the app's request. Never advertise it
  as impossible to cheat. Location is not saved.
- **Changing.** You can remove your own photo until the work is sent. A photo a customer was shown stays, and does
  not count towards the 5.
- **Sent back.** Work that was sent back, by a manager or a customer, needs a new After photo.
- **Size.** 1280 x 960, about 150 KB, counted in the company's space (docs/file-space.md).

Table `task_photos` (migration 29), `server/controllers/photo.controller.js`, `server/utils/photos.js`.
`tasks.verification_image_url` keeps the latest After photo for tasks and screens from before.

A deadline is a whole day in the company's time zone (`server/utils/due.js`): work sent on that day is on time.
Before December 2026 it counted as late, and work sent with a photo had no sending time, so older on-time figures in
Reports are lower than they should be.
