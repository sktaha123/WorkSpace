// Browser tab title per route. One place, so a new screen only needs one line here.
// The longest matching prefix wins, so '/okrs/123' resolves to the '/okrs' entry unless a more specific one exists.
const TITLES = {
  '/login': 'Sign in',
  '/register': 'Create account',
  '/forgot-password': 'Reset password',
  '/reset-password': 'Choose a new password',
  '/dashboard': 'Home',
  '/dashboard/reports': 'Reports',
  '/dashboard/day': 'Today',
  '/dashboard/day/customer': 'Customer',
  '/dashboard/week': 'Weekly summary',
  '/setup/ready': 'Ready-made start',
  '/okrs': 'Goals',
  '/calendar': 'Calendar',
  '/customers': 'Customers',
  '/work-setup': 'Work and prices',
  '/guide': 'What you can do',
  '/pay': 'Pay',
  '/counts': 'Daily count',
  '/projects': 'Projects',
  '/tasks': 'My work',
  '/verifications': 'Reviews',
  '/departments': 'Departments',
  '/attendance': 'Attendance',
  '/leaves': 'Leave',
  '/chat': 'Chat',
  '/members': 'Members',
  '/companies/new': 'Create company',
  '/company-profile': 'Company profile',
  '/company-verification': 'Company verification',
  '/notifications': 'Notifications',
  '/invites': 'Invitations',
  '/join': 'Join a company',
  '/menu': 'Menu',
  '/profile': 'Profile',
  '/users': 'Profile',
  '/companies': 'Company',
  '/superadmin': 'Super Admin',
};

const BRAND = 'Goalstrand';

export function titleFor(pathname) {
  if (pathname === '/') return BRAND;
  const match = Object.keys(TITLES)
    .filter((p) => pathname === p || pathname.startsWith(`${p}/`))
    .sort((a, b) => b.length - a.length)[0];
  return match ? `${TITLES[match]} · ${BRAND}` : `Page not found · ${BRAND}`;
}
