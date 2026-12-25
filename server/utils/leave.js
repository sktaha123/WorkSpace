// How many days of leave a person has left (docs/leave-balance.md). Days are written YYYY-MM-DD.
const { supabaseAdmin } = require('../config/supabase');
const { addDays } = require('./clock');
const { LEAVE_TYPES } = require('./enums');
const { loadHolidays } = require('./holidays');

const DAY_MS = 86400000;
const PAGE = 1000; // the most rows the database gives at once
const COLUMN = { CASUAL: 'casual_days', SICK: 'sick_days', ANNUAL: 'annual_days', MATERNITY: 'maternity_days' };
const later = (a, b) => (a > b ? a : b);
const earlier = (a, b) => (a < b ? a : b);
const dayNumber = (day) => Date.parse(`${day}T00:00:00Z`) / DAY_MS;

/** How many days with this weekday (0 Sunday to 6 Saturday) there are from `start` to `end`. */
const weekdays = (start, end, weekday) => {
  const upTo = (n) => Math.floor((n + 4 - weekday) / 7); // day 0, 1 January 1970, was a Thursday
  return upTo(dayNumber(end)) - upTo(dayNumber(start) - 1);
};

/**
 * Days of leave from `start` to `end`, both included. Days the company is closed (`holidays`) never count. Without
 * rules every other calendar day does.
 */
const countDays = (start, end, rules, holidays = rules?.holidays || []) => {
  if (end < start) return 0;
  const isOff = (weekday) => Boolean(rules) && (weekday === 0 || (weekday === 6 && rules.saturday_off));
  // A holiday on a day off is not taken away twice.
  const closed = holidays.filter((day) => start <= day && day <= end && !isOff(new Date(`${day}T00:00:00Z`).getUTCDay())).length;
  const all = dayNumber(end) - dayNumber(start) + 1 - closed;
  if (!rules) return all;
  return all - weekdays(start, end, 0) - (rules.saturday_off ? weekdays(start, end, 6) : 0);
};

/** The leave year a day is in: { start, end }. */
const yearOf = (day, startMonth = 1) => {
  const [year, month] = day.split('-').map(Number);
  const first = month >= startMonth ? year : year - 1;
  const startOfYear = (y) => `${String(y).padStart(4, '0')}-${String(startMonth).padStart(2, '0')}-01`;
  return { start: startOfYear(first), end: addDays(startOfYear(first + 1), -1) };
};

/** The leave years a leave touches. */
const yearsOf = (start, end, startMonth) => {
  const years = [yearOf(start, startMonth)];
  while (years.at(-1).end < end) years.push(yearOf(addDays(years.at(-1).end, 1), startMonth));
  return years;
};

const daysWithin = (leave, year, rules) =>
  countDays(later(leave.start_date, year.start), earlier(leave.end_date, year.end), rules);

const read = async (query) => {
  const { data, error } = await query;
  if (error) throw error;
  return data;
};

/** What decides how many days a leave takes: { rules, holidays }. `rules` is null until the Owner sets them. */
const loadRules = async (companyId) => {
  const [row, named] = await Promise.all([
    read(supabaseAdmin.from('leave_rules').select('*').eq('company_id', companyId).maybeSingle()),
    loadHolidays(companyId),
  ]);
  const holidays = named.map((h) => h.day);
  return { rules: row && { ...row, holidays }, holidays, named };
};

/** Approved and waiting leave of these people that touches the time from `from` to `to`. */
const loadLeaves = async (companyId, userIds, from, to) => {
  const rows = [];
  for (;;) {
    const page = await read(supabaseAdmin.from('leaves').select('id, user_id, leave_type, start_date, end_date, status')
      .eq('company_id', companyId).in('user_id', userIds).in('status', ['APPROVED', 'PENDING'])
      .lte('start_date', to).gte('end_date', from)
      .order('id', { ascending: true }).range(rows.length, rows.length + PAGE - 1));
    rows.push(...page);
    if (page.length < PAGE) return rows;
  }
};

/**
 * The balances of these people for every leave year between two days. `balanceOf(userId, type, year)` gives
 * { type, limit, used, waiting, left }, or null when the type has no limit. `left` counts approved leave only, and
 * is below zero when more was approved than there was.
 */
const loadBalances = async (companyId, rules, userIds, from, to) => {
  if (!userIds.length) return { own: () => ({}), balanceOf: () => null };
  const start = yearOf(from, rules.year_start_month).start;
  const { end } = yearOf(to, rules.year_start_month);
  const [allowances, leaves] = await Promise.all([
    read(supabaseAdmin.from('leave_allowances').select('user_id, leave_type, days').eq('company_id', companyId).in('user_id', userIds)),
    loadLeaves(companyId, userIds, start, end),
  ]);
  const own = (userId) => Object.fromEntries(allowances.filter((a) => a.user_id === userId).map((a) => [a.leave_type, a.days]));
  const balanceOf = (userId, type, year) => {
    const limit = own(userId)[type] ?? rules[COLUMN[type]];
    if (limit === null || limit === undefined) return null;
    const total = (status) => leaves
      .filter((l) => l.user_id === userId && l.leave_type === type && l.status === status)
      .reduce((sum, l) => sum + daysWithin(l, year, rules), 0);
    const used = total('APPROVED');
    return { type, limit, used, waiting: total('PENDING'), left: limit - used };
  };
  return { own, balanceOf };
};

/**
 * What approving this leave would do: { limit, left, over } for the leave year where it is tightest, or null when
 * the type has no limit. `left` is before this leave; `over` is by how many days it goes beyond that.
 */
const effectOf = (leave, rules, balanceOf) => {
  const effects = yearsOf(leave.start_date, leave.end_date, rules.year_start_month).map((year) => {
    const balance = balanceOf(leave.user_id, leave.leave_type, year);
    if (!balance) return null;
    const left = Math.max(0, balance.left);
    return { limit: balance.limit, left, over: Math.max(0, daysWithin(leave, year, rules) - left), after: left - daysWithin(leave, year, rules) };
  }).filter(Boolean).sort((a, b) => a.after - b.after);
  if (!effects.length) return null;
  const { limit, left, over } = effects[0];
  return { limit, left, over };
};

module.exports = { LEAVE_TYPES, COLUMN, countDays, yearOf, yearsOf, loadRules, loadBalances, effectOf };
