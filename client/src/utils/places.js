import {
  AttendanceIcon, CalendarIcon, ChatIcon, CountIcon, CustomersIcon, GoalsIcon, HomeIcon, LeaveIcon, PayIcon, PeopleIcon,
  ProjectsIcon, ReportsIcon, ReviewIcon, SettingsIcon, TasksIcon,
} from '../components/Icons';

/**
 * Everything in the app, once: where it is, what it is for and what can be done there. The side menu, the phone's Menu,
 * "What you can do", the search and the tour all read this, so they always agree (docs/finding-things.md).
 *
 * A place or an action is left out when the person may not use it: `permission` (one of several is enough), `unless`
 * (left out for who has it), `roles`, `pays`, `counts`, `feature` and `without` (only when that feature is off).
 *
 *   text      what it is for, in one line
 *   words     other words people look for it with; they are never shown
 *   actions   { label, to, state, how }. `how` says where to tap when the link cannot open it itself.
 *   setting   on an action: something the company decides once, offered in Settings too
 */
export const PLACE_GROUPS = [
  {
    title: 'Work',
    places: [
      {
        id: 'today', label: 'Today', path: '/dashboard/day', icon: ReportsIcon, permission: 'REPORTS_SEE', without: 'REPORTS',
        text: 'What the team finished today.', words: 'day summary report done finished',
        actions: [
          { label: 'Send a customer everything done today', to: '/dashboard/day', permission: 'CUSTOMERS_SEND', how: 'Tap the customer in the day', words: 'site diary share link whatsapp' },
        ],
      },
      {
        id: 'tasks', label: 'My work', path: '/tasks', icon: TasksIcon,
        text: 'Who does what, and by when.', words: 'task job todo to do assign due deadline list board',
        actions: [
          { label: 'Give someone a task', to: '/tasks', state: { create: true }, permission: 'TASKS_GIVE', words: 'new add create assign job work' },
          { label: 'Suggest a task', to: '/dashboard', unless: 'TASKS_GIVE', how: 'Near the end of your Today page', words: 'idea tell manager create add new' },
          { label: 'Finish a task and send its photo', to: '/tasks', how: 'Open the task', words: 'proof done complete picture camera' },
          { label: 'Say that you are stuck', to: '/tasks', how: 'Open the task, then tap I’m stuck', words: 'problem help blocked waiting material' },
          { label: 'Send finished work to a customer', to: '/tasks', permission: 'CUSTOMERS_SEND', how: 'Open a finished task', words: 'receipt proof link share whatsapp photo' },
          { label: 'Make a checklist', to: '/tasks', state: { open: 'checklists' }, permission: 'TASKS_GIVE', words: 'steps list sop procedure template', setting: true },
          { label: 'See tasks that repeat', to: '/tasks', state: { open: 'repeats' }, permission: 'TASKS_GIVE', words: 'daily weekly monthly every recurring routine' },
        ],
      },
      {
        id: 'reviews', label: 'Reviews', path: '/verifications', icon: ReviewIcon, permission: 'TASKS_APPROVE', badge: 'reviews',
        text: 'Finished work that waits for your yes.', words: 'check approve verify proof photo',
        actions: [
          { label: 'Approve work or send it back', to: '/verifications', words: 'accept reject check verify' },
        ],
      },
      {
        id: 'calendar', label: 'Calendar', path: '/calendar', icon: CalendarIcon,
        text: 'What is due, and who is away.', words: 'month date schedule plan holiday',
        actions: [],
      },
      {
        id: 'customers', label: 'Customers', path: '/customers', icon: CustomersIcon, permission: 'CUSTOMERS_SEE',
        text: 'Who you work for.', words: 'client party buyer contact phone address',
        actions: [
          { label: 'Add a customer', to: '/customers', state: { create: true }, words: 'new client party' },
        ],
      },
      {
        id: 'projects', label: 'Projects', path: '/projects', icon: ProjectsIcon, feature: 'PROJECTS',
        text: 'Many tasks with one deadline.', words: 'site order job group',
        actions: [
          { label: 'Start a project', to: '/projects', state: { create: true }, permission: 'PROJECTS_MANAGE', words: 'new create add' },
        ],
      },
    ],
  },
  {
    title: 'Team',
    places: [
      {
        id: 'chat', label: 'Chat', path: '/chat', icon: ChatIcon, badge: 'chat',
        text: 'Write to one person or everyone.', words: 'message talk whatsapp send voice photo file poll',
        actions: [
          { label: 'Make a group', to: '/chat', state: { open: 'group' }, permission: 'CHAT_GROUPS', words: 'new team create' },
          { label: 'Tell everyone something', to: '/chat', permission: 'CHAT_NEWS', how: 'Open Announcements', words: 'announcement news notice broadcast inform' },
        ],
      },
      {
        id: 'people', label: 'People', path: '/members', paths: ['/departments'], icon: PeopleIcon,
        text: 'Who is in the company, and their role.', words: 'member employee staff worker team contact manager admin',
        actions: [
          { label: 'Invite people', to: '/members', state: { invite: true }, permission: 'PEOPLE_INVITE', words: 'add new employee member staff worker join link whatsapp hire' },
          { label: 'Change a role or remove someone', to: '/members', permission: 'PEOPLE_MANAGE', how: 'Tap ⋯ beside the person', words: 'manager admin promote fire delete employee leave' },
          { label: 'See departments', to: '/departments', feature: 'DEPARTMENTS', words: 'team section division' },
          { label: 'Make a department', to: '/departments', state: { create: true }, feature: 'DEPARTMENTS', permission: 'DEPARTMENTS', words: 'new team section head manager create add' },
        ],
      },
    ],
  },
  {
    title: 'Time and pay',
    places: [
      {
        id: 'attendance', label: 'Attendance', path: '/attendance', icon: AttendanceIcon,
        text: 'Who is in today, and on any other day.', words: 'present absent time clock in hajri check late',
        actions: [
          { label: 'Mark yourself present', to: '/attendance', words: 'check clock in attendance today' },
          { label: 'Mark someone else present', to: '/attendance', permission: 'ATTENDANCE_MARK', how: 'Choose the day, then the person', words: 'forgot missed correct attendance employee' },
        ],
      },
      {
        id: 'leave', label: 'Leave', path: '/leaves', icon: LeaveIcon,
        text: 'Days off, and how many are left.', words: 'holiday vacation sick casual off absent balance',
        actions: [
          { label: 'Ask for days off', to: '/leaves', state: { create: true }, roles: ['ADMIN', 'MANAGER', 'EMPLOYEE'], words: 'apply request leave holiday vacation sick' },
          { label: 'Answer a leave request', to: '/leaves', permission: 'LEAVE_DECIDE', words: 'approve reject decline accept' },
          { label: 'Set how many leave days people get', to: '/leaves?show=days', permission: 'LEAVE_RULES', words: 'rules balance year limit quota sunday saturday', setting: true },
          { label: 'Add holidays', to: '/leaves?show=holidays', permission: 'HOLIDAYS', words: 'closed festival diwali eid off day', setting: true },
        ],
      },
      {
        id: 'counts', label: 'Daily count', path: '/counts', icon: CountIcon, counts: true,
        text: 'How much each person made.', words: 'piece pieces production output quantity number made factory',
        actions: [
          { label: 'Write down what was made', to: '/counts', state: { create: true }, words: 'piece add production quantity' },
          { label: 'Check the numbers', to: '/counts', permission: 'COUNTS_CHECK', words: 'approve correct piece production' },
        ],
      },
      {
        id: 'pay', label: 'Pay', path: '/pay', icon: PayIcon, pays: true,
        text: 'What each person earned.', words: 'salary wage money payroll payment earn income',
        actions: [
          { label: 'Say how people are paid', to: '/pay', state: { create: true }, roles: ['OWNER'], words: 'rule salary wage piece hour hourly day overtime bonus commission incentive rate allowance', setting: true },
          { label: 'Give an advance or an extra', to: '/pay', roles: ['OWNER'], how: 'Choose the person', words: 'loan bonus fine deduct cut money' },
          { label: 'Mark someone as paid', to: '/pay', roles: ['OWNER'], how: 'Choose the person', words: 'salary done month payment' },
          { label: 'See how your pay was worked out', to: '/pay', roles: ['ADMIN', 'MANAGER', 'EMPLOYEE'], words: 'salary bonus overtime piece' },
        ],
      },
    ],
  },
  {
    title: 'Goals and results',
    places: [
      {
        id: 'goals', label: 'Goals', path: '/okrs', icon: GoalsIcon, feature: 'GOALS',
        text: 'Numbers to reach, and how far you are.', words: 'target okr objective key result aim sales',
        actions: [
          { label: 'Set a goal', to: '/okrs', state: { create: true }, roles: ['OWNER', 'ADMIN', 'MANAGER'], words: 'new target create add daily monthly sales' },
          { label: 'Write down a new number', to: '/okrs', how: 'Tap Update or Add on the goal', words: 'progress check in result' },
          { label: 'Pick from ready-made goals', to: '/setup/ready', permission: 'GOALS_COMPANY', words: 'template example start business' },
        ],
      },
      {
        id: 'reports', label: 'Reports', path: '/dashboard/reports', paths: ['/dashboard/day', '/dashboard/week'], icon: ReportsIcon, permission: 'REPORTS_SEE', feature: 'REPORTS',
        text: 'How the company is doing.', words: 'chart graph analytics statistics performance numbers',
        actions: [
          { label: 'See what was done today', to: '/dashboard/day', words: 'day summary photos' },
          { label: 'See the last week', to: '/dashboard/week', words: 'weekly summary monday' },
          { label: 'Send a customer everything done today', to: '/dashboard/day', permission: 'CUSTOMERS_SEND', how: 'Tap the customer in the day', words: 'site diary share link whatsapp' },
        ],
      },
    ],
  },
];

/** The company's own choices. In the menu it stands apart, because it is opened now and then. */
export const SETTINGS_PLACE = {
  id: 'settings', label: 'Settings', path: '/company-profile', paths: ['/work-setup', '/company-verification'], icon: SettingsIcon,
  permission: ['COMPANY_PROFILE', 'COMPANY_FILES', 'WORK_SETUP'],
  text: 'How the app works for your company.', words: 'setting setup configure option company profile change',
  actions: [
    { label: 'Choose who may do what', to: '/company-profile?show=permissions', permission: 'COMPANY_PROFILE', words: 'permission access allow role rights hide see employee manager' },
    { label: 'Turn screens on or off', to: '/company-profile?show=setup', permission: 'COMPANY_PROFILE', words: 'simple team level feature goals projects departments reports hide show' },
    { label: 'Change the company name or logo', to: '/company-profile?show=general', permission: 'COMPANY_PROFILE', words: 'picture brand profile email phone address website' },
    { label: 'Make your price list', to: '/work-setup?show=prices', permission: 'WORK_SETUP', words: 'rate cost service product money currency' },
    { label: 'Name the steps of your work', to: '/work-setup?show=steps', permission: 'WORK_SETUP', words: 'stage status column board workflow process' },
    { label: 'Add your own details to tasks', to: '/work-setup?show=details', permission: 'WORK_SETUP', words: 'custom field extra form fill in' },
    { label: 'Save your way of working as a template', to: '/work-setup?show=template', permission: 'WORK_SETUP', roles: ['OWNER'], words: 'copy branch business model reuse' },
    { label: 'Start from a ready-made business', to: '/setup/ready', permission: 'GOALS_COMPANY', words: 'template salon factory shop restaurant agency real estate example' },
    { label: 'Free up file space', to: '/company-profile?show=storage', permission: 'COMPANY_FILES', words: 'storage photos full delete clear memory' },
    { label: 'Download all company data', to: '/company-profile?show=data', roles: ['OWNER'], words: 'excel export backup spreadsheet' },
    { label: 'Make someone else the owner', to: '/company-profile?show=hand-over', roles: ['OWNER'], words: 'hand over transfer sell' },
    { label: 'Get the company verified', to: '/company-verification', roles: ['OWNER'], words: 'verification badge documents gst' },
    { label: 'Close the company', to: '/company-profile?show=close', roles: ['OWNER'], words: 'delete remove shut end' },
  ],
};

/** Things about yourself. They need no company. */
export const YOU_PLACE = {
  id: 'you', label: 'You', path: '/profile', icon: PeopleIcon, text: 'Your own details, alerts and look.', words: 'account my profile',
  actions: [
    { label: 'Change your name, photo or phone', to: '/profile?show=details', words: 'edit profile picture number' },
    { label: 'Choose dark or light', to: '/profile?show=appearance', words: 'theme appearance colour color mode effects glass' },
    { label: 'Turn on alerts and choose a sound', to: '/menu', phone: true, how: 'Near the end of the Menu', words: 'notification sound ring push bell' },
    { label: 'Read your notifications', to: '/notifications', words: 'inbox bell alerts' },
    { label: 'Answer an invitation', to: '/invites', words: 'join accept company' },
    { label: 'Create another company', to: '/companies/new', words: 'new business second branch add' },
    { label: 'Delete your account', to: '/profile?show=delete', words: 'remove close leave' },
  ],
};

export const HOME_PLACE = { id: 'home', label: 'Home', path: '/dashboard', icon: HomeIcon, exact: true, text: 'What needs you today.', words: 'dashboard start main', actions: [] };

/** What a new owner decides first, in a sensible order. Each is an action from above, found by its link. */
export const FIRST_THINGS = ['/setup/ready', '/work-setup?show=prices', '/leaves?show=holidays', '/leaves?show=days', '/company-profile?show=permissions'];

const plain = (text) => String(text || '').toLowerCase().normalize('NFKD').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const IDLE = new Set('a an the to of for in on my your our i we do does can could how where what is are it and or some someone please want'.split(' '));

const VERBS = new Set('set add make change see new create give start get find edit open show use turn put write'.split(' '));

/** The words that say something: "how do I add a holiday" is "add holiday". */
const without = (words, set) => { const left = words.filter((word) => !set.has(word)); return left.length ? left : words; };

/** How well an entry fits: a word that starts a word of its name counts most. `every`: 0 as soon as one word fits nothing. */
function fit(entry, words, every) {
  const name = plain(entry.label).split(' ');
  const rest = plain([entry.text, entry.words].join(' ')).split(' ');
  let score = 0;
  for (const word of words) {
    const single = word.length > 3 ? word.replace(/s$/, '') : word;
    const starts = (own) => own.startsWith(single);
    if (name.some(starts)) score += 3;
    else if (rest.some(starts)) score += 1;
    else if (every) return 0;
  }
  return score;
}

/**
 * The places and actions that fit what someone typed, best first: [{ place, action }]. First those with every word, then
 * without words like "add" and "set", and in the end whatever has one of them.
 */
export function findPlaces(places, query) {
  const words = without(plain(query).split(' ').filter(Boolean), IDLE);
  if (!words.length) return [];
  const search = (asked, every) => places.flatMap((place) => [{ place, score: fit(place, asked, every) }, ...place.actions.map((action) => ({ place, action, score: fit(action, asked, every) }))])
    .filter((entry) => entry.score > 0).sort((a, b) => b.score - a.score);
  const things = without(words, VERBS);
  const tries = [() => search(words, true), () => search(things, true), () => search(things, false)];
  for (const attempt of tries) { const found = attempt(); if (found.length) return found; }
  return [];
}
