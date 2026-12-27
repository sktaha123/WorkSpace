// The company's own steps of work and extra details, for the screens (docs/work-setup.md). The server decides, with the
// same rules in server/config/work.js.
import { formatNumber, formatValue } from './okr.js';

/** Every step belongs to one of these. They decide who may do what; the company names what is in them. */
export const KINDS = [
  { id: 'TODO', name: 'Not started', title: 'To do', bar: 'bg-fg-3', empty: 'Tasks not started yet.' },
  { id: 'IN_PROGRESS', name: 'Being done', title: 'In progress', bar: 'bg-fg-2', empty: 'Drag a task here when you start it.' },
  { id: 'REVIEW', name: 'Being checked', title: 'In review', bar: 'bg-warn', empty: 'Finished work waiting for a manager.' },
  { id: 'COMPLETED', name: 'Finished', title: 'Done', bar: 'bg-ok', empty: 'Approved work ends up here.' },
];
/** The steps of a company that did not choose its own. */
export const STAGES = KINDS.map(({ id, title, bar, empty }) => ({ id, kind: id, title, bar, empty }));

export const stagesOf = (company) => {
  if (!company?.stages?.length) return STAGES;
  return company.stages.map((s) => ({ ...STAGES.find((k) => k.kind === s.kind), id: s.id, title: s.name, empty: 'Nothing here now.' }));
};
/** Where a task is. A step counts only while the task has its status; otherwise it is at the first one of that status. */
export const stageOf = (stages, task) => stages.find((s) => s.id === task.stage && s.kind === task.status) || stages.find((s) => s.kind === task.status) || stages[0];

/**
 * The one step that comes next, or null when it is someone else's move. `decides`: may approve this task outright.
 * `moves`: may change where it stands at all; someone else's task is only to look at.
 */
export function nextStep(stages, task, decides, moves = true) {
  if (!moves) return null;
  const now = stageOf(stages, task);
  const next = stages[stages.indexOf(now) + 1];
  if (!next || task.status === 'REVIEW') return null;
  if (next.kind === now.kind) return now.kind === 'COMPLETED' && !decides ? null : { label: `Move to ${next.title}`, stage: next.id };
  if (now.kind === 'TODO') return { label: 'Start', stage: next.id };
  return decides ? { label: 'Mark done', stage: stages.find((s) => s.kind === 'COMPLETED').id } : { label: 'Send for review', stage: next.id };
}

export const CURRENCIES = [['₹', 'Rupee'], ['$', 'Dollar'], ['€', 'Euro'], ['£', 'Pound']];
export const currencyOf = (company) => company?.currency || '₹';
/** ₹1,20,000 */
export const money = (company, value) => formatValue({ unit: currencyOf(company) }, value);

export const totalOf = (items) => Math.round(items.reduce((sum, i) => sum + (Number(i.price) || 0) * (Number(i.qty) || 0), 0) * 100) / 100;
export const itemText = ({ name, qty }) => (Number(qty) === 1 ? name : `${formatNumber(qty)} x ${name}`);

export const FIELD_TYPES = [
  { id: 'TEXT', name: 'Words' }, { id: 'NUMBER', name: 'A number' }, { id: 'MONEY', name: 'An amount of money' },
  { id: 'DATE', name: 'A date' }, { id: 'CHOICE', name: 'One of a list' }, { id: 'YESNO', name: 'Yes or no' },
];
const isEmpty = (value) => value === undefined || value === null || value === '';
export const fieldText = (company, field, value) => {
  if (isEmpty(value)) return '';
  if (field.type === 'YESNO') return value ? 'Yes' : 'No';
  if (field.type === 'MONEY') return money(company, value);
  if (field.type === 'NUMBER') return formatNumber(value);
  if (field.type === 'DATE') return new Date(`${value}T00:00:00`).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
  return String(value);
};
/** What must still be filled in before this work can be sent. */
export const detailsLeft = (company, task) => (company?.task_fields || []).filter((f) => f.required && isEmpty(task?.details?.[f.id]));
export const detailsLeftText = (fields) => `Fill in ${fields.map((f) => f.name).join(', ').replace(/, ([^,]+)$/, ' and $1')} first.`;
