// Pay in words (docs/pay.md). The server works out the amounts.
import { formatNumber } from './okr.js';
import { currencyOf, money } from './work.js';

/**
 * What somebody can be paid for, in groups. `item`: a number of these, written down in the daily count; without a
 * name (PIECES) they write it themselves. `amount` and `placeholder` are examples in the empty fields.
 */
export const PAID_GROUPS = [
  { title: 'What they make or do', choices: [
    { id: 'PIECES', name: 'Each piece they make', kind: 'PIECE', amount: '12', counted: true },
    { id: 'DELIVERY', name: 'Each delivery', kind: 'PIECE', item: 'delivery', amount: '40', counted: true },
    { id: 'VISIT', name: 'Each customer visit', kind: 'PIECE', item: 'customer visit', amount: '100', counted: true },
    { id: 'KM', name: 'Each kilometre', kind: 'PIECE', item: 'kilometre', amount: '4', counted: true },
    { id: 'OVER', name: 'More for each one above a number', kind: 'OVER', amount: '2', counted: true },
    { id: 'TARGET', name: 'A bonus for making enough', kind: 'TARGET', amount: '100', counted: true },
  ] },
  { title: 'Time', choices: [
    { id: 'MONTH', name: 'A salary each month', kind: 'MONTH', amount: '15000' },
    { id: 'DAY', name: 'Each day they come', kind: 'DAY', amount: '500', hint: 'Days marked present in Attendance.' },
    { id: 'HOUR', name: 'Each hour', kind: 'PIECE', item: 'hour', amount: '80', counted: true },
    { id: 'OVERTIME', name: 'Each hour of overtime', kind: 'PIECE', item: 'hour of overtime', amount: '120', counted: true },
    { id: 'NIGHT', name: 'Each night shift', kind: 'PIECE', item: 'night shift', amount: '200', counted: true },
    { id: 'OFFDAY', name: 'Work on a Sunday or holiday', kind: 'OFFDAY', amount: '300', hint: 'On top of the rest, when they are marked present on a day the company is closed.' },
    { id: 'FULL', name: 'A bonus for coming often', kind: 'FULL', amount: '1000', hint: 'Days marked present in Attendance.' },
  ] },
  { title: 'Finished work and customers', choices: [
    { id: 'PERCENT', name: 'A share of the work they finish', kind: 'PERCENT', amount: '10', hint: 'It counts the prices on their finished tasks.' },
    { id: 'TASK', name: 'Each finished task', kind: 'TASK', amount: '50' },
    { id: 'ON_TIME', name: 'Each task finished on time', kind: 'ON_TIME', amount: '20', hint: 'Finished tasks that were sent on their last day or before.' },
    { id: 'HAPPY', name: 'Each happy customer', kind: 'HAPPY', amount: '50', hint: 'When a customer answers that the work they were sent is good.' },
  ] },
  { title: 'Goals', choices: [
    { id: 'ADDED', name: 'A share of what they add to a goal', kind: 'PERCENT', about: 'GOAL', amount: '5', hint: 'For sales that people write down on a goal.' },
    { id: 'GOAL', name: 'A bonus when a goal is reached', kind: 'GOAL', about: 'GOAL', amount: '2000' },
  ] },
  { title: 'Allowances', choices: [
    { id: 'ALLOWANCE', name: 'An allowance each month', kind: 'ALLOWANCE', per: 'MONTH', amount: '1500', placeholder: 'Travel', hint: 'A fixed amount on top of the rest, such as travel, phone or rent.' },
    { id: 'DAILY', name: 'An allowance for each day they come', kind: 'ALLOWANCE', per: 'DAY', amount: '100', placeholder: 'Food', hint: 'Days marked present in Attendance.' },
  ] },
];
export const PAID_FOR = PAID_GROUPS.flatMap((g) => g.choices).map((c) => ({ about: 'ALL', ...c }));
/** Rules that follow the daily count (docs/daily-count.md). */
export const isCounted = (rule) => ['PIECE', 'OVER', 'TARGET'].includes(rule.kind);

const inPeriod = (rule) => (rule.per === 'DAY' ? 'in a day' : 'in a month');
export const isShare = (rule) => rule.kind === 'PERCENT';
export const amountText = (company, rule) => (isShare(rule) ? `${formatNumber(rule.amount)}%` : money(company, rule.amount));

/** "10% of every Haircut they finish", as the end of a sentence about somebody. */
export function ruleText(company, rule) {
  const what = rule.label || (rule.about === 'GOAL' ? 'a goal that was deleted' : 'something no longer on the price list');
  const give = amountText(company, rule);
  if (rule.kind === 'MONTH') return `${give} a month`;
  if (rule.kind === 'DAY') return `${give} for each day they come`;
  if (rule.kind === 'PIECE') return `${give} for each ${what}`;
  if (rule.kind === 'OVER') return `${give} more for each ${what} above ${formatNumber(rule.over_count)} ${inPeriod(rule)}`;
  if (rule.kind === 'TARGET') return `a bonus of ${give} when their ${what} count reaches ${formatNumber(rule.over_count)} ${inPeriod(rule)}`;
  if (rule.kind === 'FULL') return `a bonus of ${give} when they come ${rule.over_count === 1 ? '1 day' : `${rule.over_count} days`} or more in a month`;
  if (rule.kind === 'OFFDAY') return `${give} more for each Sunday or holiday they work`;
  if (rule.kind === 'ALLOWANCE') return `${give} ${rule.per === 'MONTH' ? 'a month' : 'for each day they come'} for ${rule.task_word}`;
  if (rule.kind === 'ON_TIME') return `${give} for each task they finish on time`;
  if (rule.kind === 'HAPPY') return `${give} for each happy customer`;
  if (rule.kind === 'PERCENT') return rule.about === 'GOAL' ? `${give} of what they add to ${what}` : rule.about === 'SERVICE' ? `${give} of every ${what} they finish` : `${give} of all the work they finish`;
  if (rule.kind === 'TASK') return rule.about === 'SERVICE' ? `${give} for each ${what} they finish` : `${give} for each finished task${rule.task_word ? ` with “${rule.task_word}” in its name` : ''}`;
  return `${give} when ${rule.own_part ? `they reach their own part of ${what}` : `${what} is reached`}`;
}

/** Real numbers under a new rule. `goal`: { target, unit }. */
export function exampleOf(company, rule, { price = null, goal = null, people = 1 } = {}) {
  const amount = Number(rule.amount);
  if (!amount || amount < 0 || (isShare(rule) && amount > 100)) return '';
  const part = (of) => money(company, Math.round(of * amount) / 100);
  if (rule.kind === 'MONTH') return `Somebody who starts in the middle of a month gets about half: ${money(company, Math.round(amount / 2))}.`;
  const over = Number(rule.over_count);
  if (rule.kind === 'PIECE') return `100 of them give ${money(company, amount * 100)}.`;
  if (rule.kind === 'OVER') return over > 0 ? `Somebody who makes ${formatNumber(over + 50)} gets ${money(company, amount * 50)} more for the last 50.` : '';
  if (rule.kind === 'TARGET') return rule.per === 'DAY' ? `Reached on 20 days, that is ${money(company, amount * 20)}.` : `They get ${money(company, amount)} once in that month.`;
  if (rule.kind === 'FULL') return `Somebody who comes one day less does not get it.`;
  if (rule.kind === 'OFFDAY') return `4 of them in a month give ${money(company, amount * 4)}.`;
  if (rule.kind === 'ALLOWANCE') return rule.per === 'MONTH' ? `Somebody who starts in the middle of a month gets about half: ${money(company, Math.round(amount / 2))}.` : `22 days in a month give ${money(company, amount * 22)}.`;
  if (['ON_TIME', 'HAPPY'].includes(rule.kind)) return `20 of them give ${money(company, amount * 20)}.`;
  if (rule.kind === 'DAY') return `22 days in a month give ${money(company, amount * 22)}.`;
  if (rule.kind === 'PERCENT' && rule.about === 'GOAL') return `Somebody who adds ${money(company, 10000)} gets ${part(10000)}.`;
  if (rule.kind === 'PERCENT') return price ? `${rule.label} costs ${money(company, price)}, so each one gives ${part(price)}.` : `Finished work of ${money(company, 1000)} gives ${part(1000)}.`;
  if (rule.kind === 'TASK') return `20 of them give ${money(company, amount * 20)}.`;
  if (!goal) return '';
  return people > 1 ? `If all ${people} people get it, that is ${money(company, amount * people)} each time.` : `They get ${money(company, amount)} each time it is reached.`;
}

/** One line of a month: what it is, and how it came to its amount. */
export function lineText(company, line) {
  const what = line.label;
  const times = (count) => `${formatNumber(count)} x ${money(company, line.rate)}`;
  if (line.kind === 'MONTH') return { name: 'Salary', how: line.count === line.of ? 'The whole month' : `${line.count} of ${line.of} days, ${money(company, line.rate)} a month` };
  if (line.kind === 'DAY') return { name: 'Days worked', how: times(line.count) };
  const named = what ? what.charAt(0).toUpperCase() + what.slice(1) : '';
  if (line.kind === 'PIECE') return { name: named, how: times(line.count) };
  if (line.kind === 'OVER') return { name: `${named}, above ${formatNumber(line.over)} ${inPeriod(line)}`, how: times(line.count) };
  if (line.kind === 'TARGET') return { name: `Bonus: ${what} count of ${formatNumber(line.over)} ${inPeriod(line)}`, how: line.count > 1 ? times(line.count) : 'Reached' };
  if (line.kind === 'FULL') return { name: 'Bonus for coming often', how: `${line.over} days or more` };
  if (line.kind === 'OFFDAY') return { name: 'Sundays and holidays', how: times(line.count) };
  if (line.kind === 'ALLOWANCE') return { name: `Allowance: ${what}`, how: line.of === undefined ? times(line.count) : line.count === line.of ? 'The whole month' : `${line.count} of ${line.of} days, ${money(company, line.rate)} a month` };
  if (line.kind === 'ON_TIME') return { name: 'Tasks finished on time', how: times(line.count) };
  if (line.kind === 'HAPPY') return { name: 'Happy customers', how: times(line.count) };
  if (line.kind === 'PERCENT') return { name: line.about === 'ALL' ? 'Finished work' : what || 'Finished work', how: `${formatNumber(line.rate)}% of ${money(company, line.base)}` };
  if (line.kind === 'TASK') return { name: line.about === 'SERVICE' ? what || 'Finished work' : line.word ? `Tasks with “${line.word}”` : 'Finished tasks', how: times(line.count) };
  if (line.kind === 'GOAL') return { name: `Bonus: ${what || 'goal'}`, how: `${line.own ? 'Own part reached' : 'Reached'}${line.count > 1 ? ` ${line.count} times, ${times(line.count)}` : ''}` };
  return { name: line.label, how: line.day ? new Date(`${line.day}T00:00:00`).toLocaleDateString(undefined, { day: 'numeric', month: 'short' }) : '' };
}

/** With the sign of the time it was paid, should the company have changed it since. */
export const paidMoney = (company, row) => (value) => money({ currency: row?.paid?.currency || currencyOf(company) }, value);
export const MONTHS_BACK = 24; // how far back a month can be opened
export const monthText = (month) => new Date(`${month}-01T00:00:00`).toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
export const monthBy = (month, by) => new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5)) - 1 + by, 1)).toISOString().slice(0, 7);
