// Who may do what in a company, for the screens (docs/permissions.md). The server decides, with the same list in
// server/config/permissions.js; server/test/permissions.test.js keeps the two in step.
//
// A permission belongs to a role and everyone above it. LEAD is a department manager, for their own people only.
export const LADDER = ['EMPLOYEE', 'LEAD', 'MANAGER', 'ADMIN', 'OWNER'];
const DOWN_TO_LEAD = ['OWNER', 'ADMIN', 'MANAGER', 'LEAD'];
const DOWN_TO_MANAGER = ['OWNER', 'ADMIN', 'MANAGER'];
const DOWN_TO_ADMIN = ['OWNER', 'ADMIN'];

export const PERMISSION_GROUPS = [
  { title: 'Attendance and leave', items: [
    { id: 'ATTENDANCE_MARK', name: 'Mark someone else present', text: 'For the last 7 days.', usual: 'OWNER', choices: DOWN_TO_LEAD },
    { id: 'ATTENDANCE_SEE', name: 'See everyone’s attendance and leave', usual: 'LEAD', choices: DOWN_TO_LEAD },
    { id: 'LEAVE_DECIDE', name: 'Approve or decline leave', usual: 'LEAD', choices: DOWN_TO_LEAD },
    { id: 'LEAVE_RULES', name: 'Set how many leave days people get', usual: 'OWNER', choices: DOWN_TO_ADMIN },
    { id: 'HOLIDAYS', name: 'Add and remove holidays', usual: 'OWNER', choices: DOWN_TO_MANAGER },
  ] },
  { title: 'Work', items: [
    { id: 'COUNTS_CHECK', name: 'Write down and check the daily count', text: 'How much people made, for those paid by number.', usual: 'LEAD', choices: DOWN_TO_LEAD },
    { id: 'TASKS_GIVE', name: 'Give out tasks', text: 'Everyone else can only suggest one.', usual: 'LEAD', choices: DOWN_TO_LEAD },
    { id: 'TASKS_APPROVE', name: 'Approve finished work', usual: 'LEAD', choices: DOWN_TO_LEAD },
    { id: 'TASKS_DELETE', name: 'Delete tasks', text: 'Department managers delete only tasks they made.', usual: 'LEAD', choices: DOWN_TO_LEAD },
    { id: 'CUSTOMERS_SEND', name: 'Send finished work to customers', usual: 'LEAD', choices: DOWN_TO_LEAD },
    { id: 'CUSTOMERS_SEE', name: 'See and change the customer list', usual: 'MANAGER', choices: DOWN_TO_MANAGER },
    { id: 'CUSTOMERS_CONTACT', name: 'See the customer’s phone and address', text: 'On the tasks they can open.', usual: 'EMPLOYEE', choices: [...DOWN_TO_MANAGER, 'EMPLOYEE'] },
    { id: 'PRICES_SEE', name: 'See prices', text: 'The price list, and prices on the tasks they can open.', usual: 'EMPLOYEE', choices: [...DOWN_TO_MANAGER, 'EMPLOYEE'] },
    { id: 'WORK_SETUP', name: 'Change prices, work steps and task details', usual: 'ADMIN', choices: DOWN_TO_MANAGER },
    { id: 'PROJECTS_MANAGE', name: 'Create and change projects', feature: 'PROJECTS', usual: 'MANAGER', choices: DOWN_TO_MANAGER },
    { id: 'PROJECTS_DELETE', name: 'Delete projects', text: 'With all their tasks.', feature: 'PROJECTS', usual: 'ADMIN', choices: DOWN_TO_MANAGER },
    { id: 'GOALS_COMPANY', name: 'Set company goals', feature: 'GOALS', usual: 'ADMIN', choices: DOWN_TO_MANAGER },
    { id: 'GOALS_MONEY', name: 'See money goals', text: 'Such as monthly sales. Whoever runs a goal always sees it. Someone with a part in it sees only that part.', feature: 'GOALS', usual: 'MANAGER', choices: [...DOWN_TO_MANAGER, 'EMPLOYEE'] },
    { id: 'REPORTS_SEE', name: 'See reports and summaries', usual: 'MANAGER', choices: DOWN_TO_MANAGER },
  ] },
  { title: 'Chat', items: [
    { id: 'CHAT_NEWS', name: 'Write announcements', usual: 'MANAGER', choices: DOWN_TO_MANAGER },
    { id: 'CHAT_GROUPS', name: 'Make and change groups', usual: 'MANAGER', choices: DOWN_TO_MANAGER },
    { id: 'CHAT_PIN', name: 'Pin messages and make polls', usual: 'MANAGER', choices: [...DOWN_TO_MANAGER, 'EMPLOYEE'] },
  ] },
  { title: 'People and company', items: [
    { id: 'PEOPLE_INVITE', name: 'Invite and accept people', usual: 'ADMIN', choices: DOWN_TO_ADMIN },
    { id: 'PEOPLE_MANAGE', name: 'Change roles and remove people', usual: 'ADMIN', choices: DOWN_TO_ADMIN },
    { id: 'DEPARTMENTS', name: 'Create and change departments', feature: 'DEPARTMENTS', usual: 'ADMIN', choices: DOWN_TO_ADMIN },
    { id: 'COMPANY_PROFILE', name: 'Change the company profile', usual: 'ADMIN', choices: DOWN_TO_ADMIN },
    { id: 'COMPANY_FILES', name: 'Clear old chat files', usual: 'ADMIN', choices: DOWN_TO_ADMIN },
  ] },
];

const PERMISSIONS = Object.fromEntries(PERMISSION_GROUPS.flatMap((g) => g.items).map((p) => [p.id, p]));

/** The answers in words. */
export const LEVEL_NAMES = {
  OWNER: 'Only the owner',
  ADMIN: 'Admins and the owner',
  MANAGER: 'Managers and above',
  LEAD: 'Department managers and above',
  EMPLOYEE: 'Everyone',
};

export const levelOf = (company, id) => {
  const { usual, choices } = PERMISSIONS[id];
  const chosen = company?.permissions?.[id];
  return choices.includes(chosen) ? chosen : usual;
};

/** Whether this company role has it for the whole company. */
export const roleHas = (company, role, id) => {
  const level = levelOf(company, id);
  return LADDER.indexOf(role) >= LADDER.indexOf(level === 'LEAD' ? 'MANAGER' : level);
};

/** Nobody decides about someone on their own step or above. An Owner decides about everyone. */
export const isBelow = (role, theirRole) => role === 'OWNER' || theirRole === 'EMPLOYEE' || LADDER.indexOf(role) > LADDER.indexOf(theirRole);
