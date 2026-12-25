import { locale, tr } from '../../utils/language';
// Names, colours and small rules every task view shares. The same four stage names are used on Home and Reports.
export const STAGES = [
  { id: 'TODO', title: tr('To do'), bar: 'bg-fg-3', empty: 'Tasks not started yet.' },
  { id: 'IN_PROGRESS', title: tr('In progress'), bar: 'bg-fg-2', empty: 'Drag a task here when you start it.' },
  { id: 'REVIEW', title: tr('In review'), bar: 'bg-warn', empty: 'Finished work waiting for a manager.' },
  { id: 'COMPLETED', title: tr('Done'), bar: 'bg-ok', empty: 'Approved work ends up here.' },
];

const PRIORITIES = {
  CRITICAL: { label: tr('Critical'), dot: 'bg-bad', text: 'text-bad' },
  HIGH: { label: tr('High'), dot: 'bg-warn', text: 'text-warn' },
  MEDIUM: { label: tr('Medium'), dot: 'bg-fg-2' },
  LOW: { label: tr('Low'), dot: 'bg-fg-3' },
};
export const priorityOf = (task) => PRIORITIES[String(task.priority).toUpperCase()] || PRIORITIES.MEDIUM;

const dayOf = (value) => String(value).slice(0, 10);
export const shortDate = (value) => new Date(`${dayOf(value)}T00:00:00`).toLocaleDateString(locale, { day: 'numeric', month: 'short' });

/** Due date in words. Compared by calendar day: a task due today is not overdue yet. */
export function dueOf(task) {
  if (!task.deadline) return null;
  const today = new Date().toLocaleDateString('en-CA');
  const day = dayOf(task.deadline);
  if (task.status !== 'COMPLETED' && day < today) return { text: tr('Overdue, {date}', { date: shortDate(day) }), late: true };
  return { text: day === today ? tr('Due today') : tr('Due {date}', { date: shortDate(day) }), late: false, today: day === today };
}

export const subtaskCount = (task) => {
  const all = task.subtasks || [];
  return { done: all.filter((s) => s.status === 'COMPLETED').length, total: all.length };
};

/** How many steps hold this task back: 0 unless all of them must be ticked before it is sent (docs/checklists.md). */
export const stepsToTick = (task) => {
  if (!task?.permissions?.requires_steps) return 0;
  const { done, total } = subtaskCount(task);
  return total - done;
};
export const stepsLeftText = (left) => tr(left === 1 ? 'Tick the last step, then send the work.' : 'Tick the other {n} steps, then send the work.', { n: left });

/** When a step was ticked, or nothing for older ones. */
export const tickedAt = ({ done_at: at }) => {
  if (!at) return '';
  const time = new Date(at);
  const clock = time.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' });
  return time.toDateString() === new Date().toDateString() ? clock : `${time.toLocaleDateString(locale, { day: 'numeric', month: 'short' })}, ${clock}`;
};

/** The one step that comes next, or null when it is someone else's move. `decides`: may approve this task outright. */
export function nextStep(task, decides) {
  if (task.status === 'TODO') return { label: tr('Start'), status: 'IN_PROGRESS' };
  if (task.status === 'IN_PROGRESS') return decides ? { label: tr('Mark done'), status: 'COMPLETED' } : { label: tr('Send for review'), status: 'REVIEW' };
  return null;
}

/** Who or what a task is for, in one short line: its customer, else its project. */
export const placeOf = (task) => task.customer || task.projects?.name;
