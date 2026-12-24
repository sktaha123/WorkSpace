// When a repeating task comes back (docs/repeating-tasks.md). Days are written YYYY-MM-DD.
const { addDays } = require('./clock');

const DAYS_AHEAD = 6; // how long before its due day a task appears

const weekdayOf = (day) => new Date(`${day}T00:00:00Z`).getUTCDay() || 7; // 1 Monday to 7 Sunday
const dayNumber = (day) => Number(day.slice(8));
const later = (a, b) => (a > b ? a : b);

/** The day `number` of the month that is `months` after the one of `day`, or that month's last day. */
const inMonth = (day, months, number) => {
  const [year, month] = day.split('-').map(Number);
  const last = new Date(Date.UTC(year, month + months, 0)).getUTCDate();
  return new Date(Date.UTC(year, month - 1 + months, Math.min(number, last))).toISOString().slice(0, 10);
};

/** The first due day after `day`. */
const nextAfter = ({ frequency, weekdays, month_day: monthDay }, day) => {
  if (frequency === 'MONTH') {
    const thisMonth = inMonth(day, 0, monthDay);
    return thisMonth > day ? thisMonth : inMonth(day, 1, monthDay);
  }
  let next = addDays(day, 1);
  while (!weekdays.includes(weekdayOf(next))) next = addDays(next, 1);
  return next;
};

/**
 * { next_due, next_on } after the task due on `last` (null when there is none). Days that passed are skipped, and
 * a task never appears before the day after the previous one was due. `wanted` is a due day someone chose.
 */
const plan = (rule, last, today, wanted = null) => {
  const due = wanted || nextAfter(rule, later(last || '', addDays(today, -1)));
  const early = addDays(due, -DAYS_AHEAD);
  return { next_due: due, next_on: last ? later(early, addDays(last, 1)) : early };
};

/** Checks a schedule sent by a form; `day` gives a monthly one its day. Returns { value } or { error }. */
const readSchedule = (sent, day) => {
  if (sent?.frequency === 'MONTH') return { value: { frequency: 'MONTH', weekdays: null, month_day: dayNumber(day) } };
  if (sent?.frequency !== 'WEEK') return { error: 'Choose how often the task repeats.' };
  const weekdays = Array.isArray(sent.weekdays) ? [...new Set(sent.weekdays)].sort() : [];
  if (!weekdays.length || !weekdays.every((d) => Number.isInteger(d) && d >= 1 && d <= 7)) {
    return { error: 'Choose at least one day of the week.' };
  }
  return { value: { frequency: 'WEEK', weekdays, month_day: null } };
};

module.exports = { nextAfter, plan, readSchedule, dayNumber };
