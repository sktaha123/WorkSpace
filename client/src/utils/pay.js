// Pay in words (docs/pay.md). The server works out the amounts.
import { formatNumber } from './okr.js';
import { currencyOf, money } from './work.js';

/** What somebody can be paid for: [id, words, kind, about]. */
export const PAID_FOR = [
  { id: 'MONTH', name: 'A salary each month', kind: 'MONTH', about: 'ALL', amount: '15000' },
  { id: 'DAY', name: 'Each day they come', kind: 'DAY', about: 'ALL', amount: '500', hint: 'Days marked present in Attendance.' },
  { id: 'PERCENT', name: 'A share of the work they finish', kind: 'PERCENT', about: 'ALL', amount: '10', hint: 'It counts the prices on their finished tasks.' },
  { id: 'TASK', name: 'An amount for each finished task', kind: 'TASK', about: 'ALL', amount: '50' },
  { id: 'ADDED', name: 'A share of what they add to a goal', kind: 'PERCENT', about: 'GOAL', amount: '5', hint: 'For sales that people write down on a goal.' },
  { id: 'GOAL', name: 'A bonus when a goal is reached', kind: 'GOAL', about: 'GOAL', amount: '2000' },
];

export const isShare = (rule) => rule.kind === 'PERCENT';
export const amountText = (company, rule) => (isShare(rule) ? `${formatNumber(rule.amount)}%` : money(company, rule.amount));

/** "10% of every Haircut they finish", as the end of a sentence about somebody. */
export function ruleText(company, rule) {
  const what = rule.label || (rule.about === 'GOAL' ? 'a goal that was deleted' : 'something no longer on the price list');
  const give = amountText(company, rule);
  if (rule.kind === 'MONTH') return `${give} a month`;
  if (rule.kind === 'DAY') return `${give} for each day they come`;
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
  if (line.kind === 'PERCENT') return { name: line.about === 'ALL' ? 'Finished work' : what || 'Finished work', how: `${formatNumber(line.rate)}% of ${money(company, line.base)}` };
  if (line.kind === 'TASK') return { name: line.about === 'SERVICE' ? what || 'Finished work' : line.word ? `Tasks with “${line.word}”` : 'Finished tasks', how: times(line.count) };
  if (line.kind === 'GOAL') return { name: `Bonus: ${what || 'goal'}`, how: `${line.own ? 'Own part reached' : 'Reached'}${line.count > 1 ? ` ${line.count} times, ${times(line.count)}` : ''}` };
  return { name: line.label, how: line.day ? new Date(`${line.day}T00:00:00`).toLocaleDateString(undefined, { day: 'numeric', month: 'short' }) : '' };
}

/** With the sign of the time it was paid, should the company have changed it since. */
export const paidMoney = (company, row) => (value) => money({ currency: row?.paid?.currency || currencyOf(company) }, value);
export const monthText = (month) => new Date(`${month}-01T00:00:00`).toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
export const monthBy = (month, by) => new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5)) - 1 + by, 1)).toISOString().slice(0, 7);
