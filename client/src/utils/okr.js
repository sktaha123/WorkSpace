// Words and numbers for the goal screens. No rules live here: the server decides what is allowed and works out how a
// goal is going (server/utils/goal-math.js). This only formats and labels.
import { dayText } from './days.js';

export const LEVELS = ['COMPANY', 'DEPARTMENT', 'INDIVIDUAL'];
export const LEVEL_LABELS = { COMPANY: 'Company', DEPARTMENT: 'Department', INDIVIDUAL: 'Individual' };
export const STATUS_LABELS = { DRAFT: 'Draft', ACTIVE: 'Active', ARCHIVED: 'Archived' };

export const HEALTH = {
  ON_TRACK: { label: 'On track', badge: 'ws-badge-green', bar: 'bg-ok', text: 'text-ok' },
  AT_RISK: { label: 'A little off', badge: 'ws-badge-amber', bar: 'bg-warn', text: 'text-warn' },
  OFF_TRACK: { label: 'Off track', badge: 'ws-badge-red', bar: 'bg-bad', text: 'text-bad' },
};
export const healthMeta = (health) => HEALTH[health] || { label: 'No data yet', badge: 'ws-badge-gray', bar: 'bg-surface-3', text: 'text-fg-3' };

/** Convenience only: which levels to offer in the create form. The server still decides. */
export const levelsForRole = (role) => { // goalRole of usePermissions
  if (role === 'OWNER' || role === 'ADMIN') return LEVELS;
  if (role === 'MANAGER') return ['DEPARTMENT', 'INDIVIDUAL'];
  return ['INDIVIDUAL'];
};

const trim = (n) => {
  const v = Number(n);
  if (!Number.isFinite(v)) return '-';
  return Number.isInteger(v) ? String(v) : String(Number(v.toFixed(2)));
};
export const formatNumber = trim;
export const formatPct = (n) => `${trim(n)}%`;

// 3,00,000 for rupees, wherever the phone is set to.
const grouped = (kr, value) => Number(value).toLocaleString(kr.unit === '₹' ? 'en-IN' : undefined, { maximumFractionDigits: 2 });

export function formatValue(kr, value) {
  if (kr.type === 'BINARY') return Number(value) >= 1 ? 'Done' : 'Not done';
  if (kr.type === 'PERCENT') return formatPct(value);
  if (/^[$₹€£]$/.test(kr.unit || '')) return `${Number(value) < 0 ? '-' : ''}${kr.unit}${grouped(kr, Math.abs(Number(value)))}`;
  return `${grouped(kr, value)}${kr.unit ? ` ${kr.unit}` : ''}`;
}

export function formatDate(value) {
  if (!value) return '';
  const d = new Date(String(value).length <= 10 ? `${value}T00:00:00` : value);
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
}

const count = (n, one) => `${n} ${one}${n === 1 ? '' : 's'}`;
const short = (day) => dayText(day, { day: 'numeric', month: 'short' });

// ---- When a goal runs ------------------------------------------------------------------------
export const REPEATS = { WEEK: { now: 'This week', every: 'Every week', one: 'week' }, MONTH: { now: 'This month', every: 'Every month', one: 'month' }, QUARTER: { now: 'These 3 months', every: 'Every 3 months', one: '3 months' } };

/** "This month", "Until 28 Feb" */
export function periodName(goal) {
  if (!goal.period) return '';
  if (goal.waits) return `Starts ${short(goal.period.start)}`;
  if (goal.repeats) return REPEATS[goal.repeats].now;
  return `${goal.period.ended ? 'Ended' : 'Until'} ${short(goal.period.end)}`;
}
/** Days that count: closed days and holidays do not. */
export const daysLeft = ({ days_left, ended } = {}) => (ended ? '' : days_left ? `${count(days_left, 'working day')} left` : 'No working days left');
export const rangeText = ({ start, end }) => `${short(start)} to ${short(end)}`;

/** Goals people work on now, and those that are over or put away. */
export const isPast = (goal) => Boolean(goal.over) || goal.status === 'ARCHIVED';
export const running = (goals) => (goals || []).filter((g) => !isPast(g));

// ---- What a number says ----------------------------------------------------------------------
/** Where a number comes from. `kind` is the first question of the form. */
export const SOURCES = {
  ENTRIES: { kind: 'REACH', label: 'People add it as it happens', text: 'Whoever made the sale or did the visit adds it.' },
  TASKS_DONE: { kind: 'REACH', label: 'Finished tasks', text: 'The app counts every task that is finished.', counted: true, word: true },
  SALES: { kind: 'REACH', label: 'Prices of finished work', text: 'The app adds up the price of every task that is finished.', counted: true, word: true, money: true },
  ON_TIME: { kind: 'KEEP', label: 'Tasks finished on time', text: 'The app counts it from the due dates.', counted: true, word: true, percent: true, usual: 90 },
  FIRST_TIME: { kind: 'KEEP', label: 'Work right the first time', text: 'Work that was approved without being sent back.', counted: true, word: true, percent: true, usual: 90 },
  HAPPY: { kind: 'KEEP', label: 'Happy customers', text: 'Of the customers who answered on their receipt.', counted: true, percent: true, usual: 95 },
  COMPLAINTS: { kind: 'KEEP', label: 'Complaints, as few as possible', text: 'Customers who said that something was wrong.', counted: true, most: true, usual: 2 },
  WORK: { kind: 'FINISH', label: 'When its work is done', text: 'It fills as the projects and tasks you link to it are finished.' },
  CHECKIN: { label: 'Somebody types it' },
};
/** What the source is called for this number. */
export const sourceLabel = (kr) => (kr.source !== 'CHECKIN' ? SOURCES[kr.source].label : kr.type === 'BINARY' ? 'Marked by hand' : 'Typed by hand');

export const targetText = (kr, target = kr.progress?.target ?? kr.target_value) => {
  if (target === null) return ''; // somebody's own part, without a number to reach
  if (kr.aim === 'AT_LEAST') return `at least ${formatValue(kr, target)}`;
  if (kr.aim === 'AT_MOST') return `at most ${formatValue(kr, target)}`;
  return `of ${formatValue(kr, target)}`;
};
export const valueText = (kr, value = kr.progress?.value) => (value === null || value === undefined ? 'Nothing yet' : formatValue(kr, value));

/** One line for a number in a list: "₹1,20,000 of ₹3,00,000", "92% now, at least 90%", "3 of 8 done". */
export function numberLine(kr) {
  if (kr.type === 'BINARY') return valueText(kr);
  if (kr.source === 'WORK') return `${formatPct(Math.round(kr.progress.value))} of its work is done`;
  if (kr.aim === 'REACH') return `${kr.mine_only ? 'You: ' : ''}${valueText(kr)} ${targetText(kr)}`.trim();
  return `${valueText(kr)}${kr.progress.value === null ? '' : ' now'}, ${targetText(kr)}`;
}
export function goalLine(goal) {
  const numbers = goal.keyResults || [];
  if (numbers.length === 1) return numberLine(numbers[0]);
  return numbers.length ? count(numbers.length, 'number') : 'No number to follow yet';
}
/** "₹13,850 a day": what it takes from now on. Empty when there is nothing to say. */
export const needText = (kr, need = kr.progress?.need_per_day) => {
  if (!need) return '';
  const whole = need >= 10 ? Math.ceil(need) : Math.ceil(need * 10) / 10;
  return `${formatValue(kr, whole)} a day`;
};
/** What came in today and what today asks for, in words, and how much of it is there. The target is rounded up. */
export const todayAmounts = (kr, today) => {
  const target = Math.ceil(today.target);
  return { done: formatValue(kr, today.done), target: formatValue(kr, target), reached: today.done >= today.target, share: Math.max(0, Math.min(100, (today.done / target) * 100)) };
};
/** Only somebody's own part of a money goal, without a number to reach: there is nothing to judge. */
export const hasNoTarget = ({ keyResults = [] }) => keyResults.length === 1 && keyResults[0].mine_only === true && keyResults[0].target_value === null;
/** The large figure of a goal: how far it is, or for a level to keep, where it stands. */
export function goalFigure(goal) {
  const numbers = goal.keyResults || [];
  if (hasNoTarget(goal)) return formatValue(numbers[0], numbers[0].progress.value);
  if (numbers.length === 1 && numbers[0].aim !== 'REACH') return numbers[0].progress.value === null ? '-' : formatValue(numbers[0], numbers[0].progress.value);
  return `${Math.round(goal.progress?.progress_pct || 0)}%`;
}

export const initials = (person) => {
  const text = String(person?.name || '').trim();
  if (!text) return '?';
  const words = text.split(/\s+/);
  return (words.length === 1 ? words[0].slice(0, 2) : words[0][0] + words[1][0]).toUpperCase();
};

// ---- Numbers nobody updates ----------------------------------------------------------------
// Display only: the server returns last_checkin_at, the client decides what counts as stale.
export const STALE_DAYS = 14;
const DAY_MS = 86400000;

/** Whole days since the key result's last check-in (or since it was created when it has none). */
export function checkinAgeDays(kr, now = Date.now()) {
  const ref = Date.parse(kr.last_checkin_at || kr.created_at);
  if (Number.isNaN(ref)) return null;
  return Math.max(0, Math.floor((now - ref) / DAY_MS));
}

export function checkinAgeLabel(kr, now = Date.now()) {
  const days = checkinAgeDays(kr, now);
  const never = !kr.last_checkin_at;
  if (days === null) return never ? 'Not updated yet' : '';
  if (never) return 'Not updated yet';
  if (days === 0) return 'Updated today';
  return `Updated ${days} day${days === 1 ? '' : 's'} ago`;
}

/** A number somebody types, on a goal that is running and not there yet, that nobody touched for STALE_DAYS. */
export function needsUpdate(kr, goal, now = Date.now()) {
  if (kr.source !== 'CHECKIN' || goal?.status !== 'ACTIVE' || isPast(goal)) return false;
  if (kr.aim === 'REACH' && Number(kr.progress?.progress_pct ?? 0) >= 100) return false;
  const days = checkinAgeDays(kr, now);
  return days !== null && days >= STALE_DAYS;
}

/** What a person can do about one of their numbers. */
export const actionLabel = (kr) => (kr.source === 'ENTRIES' ? 'Add' : 'Update');
/** Under one of my own numbers: my part when I have one, else all of it. */
export function myLine(kr) {
  const { share } = kr;
  if (!share) return [numberLine(kr), kr.source === 'CHECKIN' ? checkinAgeLabel(kr) : needText(kr)].filter(Boolean).join(' · ');
  if (share.target === null) return [`You added ${formatValue(kr, share.value)}`, !kr.mine_only && numberLine(kr)].filter(Boolean).join(' · ');
  return [`You: ${formatValue(kr, share.value)} of ${formatValue(kr, share.target)}`, needText(kr, share.need_per_day)].filter(Boolean).join(' · ');
}
