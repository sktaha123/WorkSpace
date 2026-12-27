// Who may do what in a company (docs/permissions.md). Each permission belongs to a role and everyone above it. A company
// keeps only what its Owner changed (companies.permissions); the rest is `usual`. The screens read the same list from
// client/src/utils/permissions.js; test/permissions.test.js keeps the two in step.
//
// LEAD is a department manager. Being one is a position, not a role, so a permission given to LEAD reaches only the
// people of their department.
const LADDER = ['EMPLOYEE', 'LEAD', 'MANAGER', 'ADMIN', 'OWNER'];
const DOWN_TO_LEAD = ['OWNER', 'ADMIN', 'MANAGER', 'LEAD'];
const DOWN_TO_MANAGER = ['OWNER', 'ADMIN', 'MANAGER'];
const DOWN_TO_ADMIN = ['OWNER', 'ADMIN'];

const PERMISSIONS = {
  ATTENDANCE_MARK: { usual: 'OWNER', choices: DOWN_TO_LEAD },
  ATTENDANCE_SEE: { usual: 'LEAD', choices: DOWN_TO_LEAD },
  COUNTS_CHECK: { usual: 'LEAD', choices: DOWN_TO_LEAD },
  LEAVE_DECIDE: { usual: 'LEAD', choices: DOWN_TO_LEAD },
  LEAVE_RULES: { usual: 'OWNER', choices: DOWN_TO_ADMIN },
  HOLIDAYS: { usual: 'OWNER', choices: DOWN_TO_MANAGER },
  TASKS_GIVE: { usual: 'LEAD', choices: DOWN_TO_LEAD },
  TASKS_APPROVE: { usual: 'LEAD', choices: DOWN_TO_LEAD },
  TASKS_DELETE: { usual: 'LEAD', choices: DOWN_TO_LEAD },
  CUSTOMERS_SEND: { usual: 'LEAD', choices: DOWN_TO_LEAD },
  CUSTOMERS_SEE: { usual: 'MANAGER', choices: DOWN_TO_MANAGER },
  CUSTOMERS_CONTACT: { usual: 'EMPLOYEE', choices: [...DOWN_TO_MANAGER, 'EMPLOYEE'] },
  PRICES_SEE: { usual: 'EMPLOYEE', choices: [...DOWN_TO_MANAGER, 'EMPLOYEE'] },
  WORK_SETUP: { usual: 'ADMIN', choices: DOWN_TO_MANAGER },
  PROJECTS_MANAGE: { usual: 'MANAGER', choices: DOWN_TO_MANAGER },
  PROJECTS_DELETE: { usual: 'ADMIN', choices: DOWN_TO_MANAGER },
  GOALS_COMPANY: { usual: 'ADMIN', choices: DOWN_TO_MANAGER },
  GOALS_MONEY: { usual: 'MANAGER', choices: [...DOWN_TO_MANAGER, 'EMPLOYEE'] },
  REPORTS_SEE: { usual: 'MANAGER', choices: DOWN_TO_MANAGER },
  CHAT_GROUPS: { usual: 'MANAGER', choices: DOWN_TO_MANAGER },
  CHAT_NEWS: { usual: 'MANAGER', choices: DOWN_TO_MANAGER },
  CHAT_PIN: { usual: 'MANAGER', choices: [...DOWN_TO_MANAGER, 'EMPLOYEE'] },
  PEOPLE_INVITE: { usual: 'ADMIN', choices: DOWN_TO_ADMIN },
  PEOPLE_MANAGE: { usual: 'ADMIN', choices: DOWN_TO_ADMIN },
  DEPARTMENTS: { usual: 'ADMIN', choices: DOWN_TO_ADMIN },
  COMPANY_PROFILE: { usual: 'ADMIN', choices: DOWN_TO_ADMIN },
  COMPANY_FILES: { usual: 'ADMIN', choices: DOWN_TO_ADMIN },
};

/** The lowest step of the ladder that has this permission. An answer that is not a choice counts as the usual one. */
const levelOf = (company, key) => {
  const { usual, choices } = PERMISSIONS[key];
  const chosen = company?.permissions?.[key];
  return choices.includes(chosen) ? chosen : usual;
};

/** Whether this company role has it for the whole company. */
const roleHas = (company, role, key) => {
  const level = levelOf(company, key);
  return LADDER.indexOf(role) >= LADDER.indexOf(level === 'LEAD' ? 'MANAGER' : level);
};

const rolesWith = (company, key) => ['OWNER', 'ADMIN', 'MANAGER', 'EMPLOYEE'].filter((role) => roleHas(company, role, key));

/** What to save after `changes` ({ KEY: level }), or { error }. Usual answers are not kept, so a later version can change them. */
const changed = (company, changes) => {
  if (!changes || typeof changes !== 'object' || Array.isArray(changes) || !Object.keys(changes).length) return { error: 'Nothing to change.' };
  const next = Object.fromEntries(Object.keys(PERMISSIONS).map((key) => [key, levelOf(company, key)]));
  for (const [key, level] of Object.entries(changes)) {
    if (!Object.hasOwn(PERMISSIONS, key)) return { error: 'This permission does not exist.' };
    if (!PERMISSIONS[key].choices.includes(level)) return { error: `Choose one of: ${PERMISSIONS[key].choices.join(', ')}.` };
    next[key] = level;
  }
  return { value: Object.fromEntries(Object.entries(next).filter(([key, level]) => level !== PERMISSIONS[key].usual)) };
};

module.exports = { PERMISSIONS, LADDER, levelOf, roleHas, rolesWith, changed };
