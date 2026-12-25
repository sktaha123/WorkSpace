// Screens that belong together, shown as tabs. The sidebar highlights a section on any of its tabs.
// `roles` only hides a tab; the server still enforces access.
export const SECTIONS = {
  inbox: [
    { label: 'Notifications', path: '/notifications' },
    { label: 'Invitations', path: '/invites' },
  ],
  reports: [
    { label: 'Reports', path: '/dashboard/reports', roles: ['OWNER', 'ADMIN', 'MANAGER'] },
    { label: 'Today', path: '/dashboard/day', roles: ['OWNER', 'ADMIN', 'MANAGER'] },
    { label: 'Weekly summary', path: '/dashboard/week', roles: ['OWNER', 'ADMIN', 'MANAGER'] },
  ],
  people: [
    { label: 'Members', path: '/members' },
    { label: 'Departments', path: '/departments' },
  ],
  time: [
    { label: 'Attendance', path: '/attendance' },
    { label: 'Leave', path: '/leaves' },
  ],
  settings: [
    { label: 'Company profile', path: '/company-profile' },
    { label: 'Verification', path: '/company-verification', roles: ['OWNER'] },
  ],
};

export const sectionFor = (pathname) =>
  Object.values(SECTIONS).find((tabs) => tabs.some((tab) => tab.path === pathname)) || null;

// Screens that need a company. Without one, the app shows the workspace setup instead.
const COMPANY_PATHS = [
  '/dashboard', '/calendar', '/tasks', '/okrs', '/projects', '/verifications', '/members', '/departments',
  '/attendance', '/leaves', '/chat', '/company-profile', '/company-verification',
];

export const needsCompany = (pathname) =>
  COMPANY_PATHS.some((path) => pathname === path || pathname.startsWith(`${path}/`));
