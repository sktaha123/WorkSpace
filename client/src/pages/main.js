/** The screens of the menu. Each is its own file, fetched ahead of time so that opening one does not wait for it. */
export const mainPages = {
  dashboard: () => import('./Home'),
  tasks: () => import('./Tasks'),
  chat: () => import('./RealtimeChat'),
  projects: () => import('./Projects'),
  calendar: () => import('./CalendarPage'),
  verifications: () => import('./TaskVerifications'),
  attendance: () => import('./AttendancePage'),
  leaves: () => import('./LeavesPage'),
  members: () => import('./MembersPage'),
  departments: () => import('./Departments'),
  okrs: () => import('./Okrs'),
  notifications: () => import('./NotificationsPage'),
};

const whenIdle = () => new Promise((resolve) => {
  if (window.requestIdleCallback) window.requestIdleCallback(resolve, { timeout: 4000 });
  else setTimeout(resolve, 300);
});

/** Fetches the screen of this address now and the others one by one when the browser has nothing to do. */
export async function fetchPages(pathname) {
  const [, first] = pathname.split('/');
  try {
    await mainPages[first]?.();
    if (navigator.connection?.saveData) return;
    await new Promise((resolve) => { setTimeout(resolve, 2500); }); // the data of the first screen goes first
    for (const [name, load] of Object.entries(mainPages)) {
      if (name === first) continue;
      await whenIdle();
      await load();
    }
  } catch { /* fetched again when the screen is opened */ }
}
