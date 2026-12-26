// Days in which an owner can open a closed company again. The database decides with the same number (migration 48).
const REOPEN_DAYS = 30;
const erasedOn = (closedAt) => new Date(new Date(closedAt).getTime() + REOPEN_DAYS * 86400000).toISOString();

/** Nobody works in a company that is suspended or closed: no screens, reminders, links or messages. */
const isOpen = (company) => Boolean(company) && !['SUSPENDED', 'CLOSED'].includes(company.status);

module.exports = { REOPEN_DAYS, erasedOn, isOpen };
