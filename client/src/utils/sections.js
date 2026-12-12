// Screens that belong together, shown as tabs. The sidebar highlights a section on any of its tabs.
// `roles` only hides a tab; the server still enforces access.
export const SECTIONS = {
  home: [
    { label: 'Today', path: '/dashboard' },
    { label: 'Reports', path: '/dashboard/reports' },
  ],
  inbox: [
    { label: 'Notifications', path: '/notifications' },
    { label: 'Needs your review', path: '/verifications', roles: ['OWNER', 'ADMIN', 'MANAGER'] },
    { label: 'Invitations', path: '/invites' },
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
  '/dashboard', '/tasks', '/okrs', '/projects', '/verifications', '/members', '/departments',
  '/attendance', '/leaves', '/chat', '/company-profile', '/company-verification',
];

export const needsCompany = (pathname) =>
  COMPANY_PATHS.some((path) => pathname === path || pathname.startsWith(`${path}/`));
