import { fetchScreen } from '../utils/screens';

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

/** The screens people see without an account. */
export const openPages = {
  landing: () => import('./LandingPage'),
  login: () => import('../layouts/AuthLayout'),
  join: () => import('./JoinPage'),
  r: () => import('./ReceiptPage'),
  d: () => import('./DayPage'),
};

/** The screen the app opens with. vite.config.js (first-screen) has its files on their way already. */
export function openingPage(pathname) {
  const name = pathname.split('/')[1];
  if (mainPages[name]) return { load: mainPages[name], open: false };
  if (!name) return { load: openPages.landing, open: true };
  const load = openPages[name === 'register' ? 'login' : name];
  return { load, open: Boolean(load) };
}

const whenIdle = () => new Promise((resolve) => {
  if (window.requestIdleCallback) window.requestIdleCallback(resolve, { timeout: 4000 });
  else setTimeout(resolve, 300);
});

/** Fetches the screen of this address now and the others one by one when the browser has nothing to do. */
export async function fetchPages(pathname) {
  const [, first] = pathname.split('/');
  try {
    if (mainPages[first]) await fetchScreen(mainPages[first]);
    if (navigator.connection?.saveData) return;
    await new Promise((resolve) => { setTimeout(resolve, 2500); }); // the data of the first screen goes first
    for (const [name, load] of [['search', () => import('../components/CommandPalette')], ...Object.entries(mainPages)]) {
      if (name === first) continue;
      await whenIdle();
      await fetchScreen(load);
    }
  } catch { /* fetched again when the screen is opened */ }
}
