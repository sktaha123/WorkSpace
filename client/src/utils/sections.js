// Screens that belong together, shown as tabs under one title, the same name the sidebar uses. The sidebar highlights a section on any of its tabs.
// `permission` (or `roles`) only hides a tab; the server still enforces access. `feature` hides it in companies that turned it off (utils/levels.js).
export const SECTIONS = {
  inbox: {
    title: 'Inbox',
    tabs: [
      { label: 'Notifications', path: '/notifications' },
      { label: 'Invitations', path: '/invites' },
    ],
  },
  reports: {
    title: 'Reports',
    tabs: [
      { label: 'Numbers', path: '/dashboard/reports', feature: 'REPORTS', permission: 'REPORTS_SEE' },
      { label: 'Today', path: '/dashboard/day', permission: 'REPORTS_SEE' },
      { label: 'Weekly summary', path: '/dashboard/week', feature: 'REPORTS', permission: 'REPORTS_SEE' },
    ],
  },
  people: {
    title: 'People',
    tabs: [
      { label: 'Members', path: '/members' },
      { label: 'Departments', path: '/departments', feature: 'DEPARTMENTS' },
    ],
  },
  time: {
    title: 'Time',
    tabs: [
      { label: 'Attendance', path: '/attendance' },
      { label: 'Leave', path: '/leaves' },
    ],
  },
  settings: {
    title: 'Settings',
    tabs: [
      { label: 'Company profile', path: '/company-profile', permission: ['COMPANY_PROFILE', 'COMPANY_FILES'] },
      { label: 'Work and prices', path: '/work-setup', permission: 'WORK_SETUP' },
      { label: 'Verification', path: '/company-verification', roles: ['OWNER'] },
    ],
  },
};

/** Whether this role may open a tab or a menu item. Of several permissions one is enough. `who` comes from usePermissions. */
export const mayOpen = (entry, who) => (!entry.roles || entry.roles.includes(who.role))
  && (!entry.pays || who.pays)
  && (!entry.counts || who.counts)
  && (!entry.permission || [].concat(entry.permission).some(who.may));

export const sectionFor = (pathname) =>
  Object.values(SECTIONS).find(({ tabs }) => tabs.some((tab) => tab.path === pathname)) || null;

// Screens that need a company. Without one, the app shows the workspace setup instead.
const COMPANY_PATHS = [
  '/dashboard', '/calendar', '/tasks', '/customers', '/okrs', '/projects', '/verifications', '/members', '/departments',
  '/attendance', '/leaves', '/chat', '/company-profile', '/company-verification', '/setup/ready', '/work-setup', '/pay', '/counts',
];

export const needsCompany = (pathname) =>
  COMPANY_PATHS.some((path) => pathname === path || pathname.startsWith(`${path}/`));
