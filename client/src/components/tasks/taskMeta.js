// Names, colours and small rules every task view shares. The same four stage names are used on Home and Reports.
export const STAGES = [
  { id: 'TODO', title: 'To do', bar: 'bg-fg-3', empty: 'Tasks not started yet.' },
  { id: 'IN_PROGRESS', title: 'In progress', bar: 'bg-fg-2', empty: 'Drag a task here when you start it.' },
  { id: 'REVIEW', title: 'In review', bar: 'bg-warn', empty: 'Finished work waiting for a manager.' },
  { id: 'COMPLETED', title: 'Done', bar: 'bg-ok', empty: 'Approved work ends up here.' },
];

/** What the person who gets a new task may do, until someone chooses otherwise. */
export const NEW_TASK_PERMISSIONS = {
  can_create_subtasks: true,
  can_edit_task: false,
  can_reassign_task: false,
  can_mark_complete: true,
  can_invite_collaborators: false,
  requires_proof_of_work: false,
};

const PRIORITIES = {
  CRITICAL: { label: 'Critical', dot: 'bg-bad', text: 'text-bad' },
  HIGH: { label: 'High', dot: 'bg-warn', text: 'text-warn' },
  MEDIUM: { label: 'Medium', dot: 'bg-fg-2' },
  LOW: { label: 'Low', dot: 'bg-fg-3' },
};
export const priorityOf = (task) => PRIORITIES[String(task.priority).toUpperCase()] || PRIORITIES.MEDIUM;

const dayOf = (value) => String(value).slice(0, 10);
export const shortDate = (value) => new Date(`${dayOf(value)}T00:00:00`).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });

/** Due date in words. Compared by calendar day: a task due today is not overdue yet. */
export function dueOf(task) {
  if (!task.deadline) return null;
  const today = new Date().toLocaleDateString('en-CA');
  const day = dayOf(task.deadline);
  if (task.status !== 'COMPLETED' && day < today) return { text: `Overdue, ${shortDate(day)}`, late: true };
  return { text: day === today ? 'Due today' : `Due ${shortDate(day)}`, late: false };
}

/** Finished work, the latest first. */
const finishedAt = (task) => String(task.reviewed_at || task.updated_at || '');
export const latestFirst = (tasks) => [...tasks].sort((a, b) => finishedAt(b).localeCompare(finishedAt(a)));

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
export const stepsLeftText = (left) => (left === 1 ? 'Tick the last step, then send the work.' : `Tick the other ${left} steps, then send the work.`);

/** When a step was ticked, or nothing for older ones. */
export const tickedAt = ({ done_at: at }) => {
  if (!at) return '';
  const time = new Date(at);
  const clock = time.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
  return time.toDateString() === new Date().toDateString() ? clock : `${time.toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}, ${clock}`;
};

/**
 * The one step that comes next, or null when it is someone else's move. `decides`: may approve this task
 * outright. `moves`: may change where it stands at all; someone else's task is only to look at. */
export function nextStep(task, decides, moves = true) {
  if (!moves) return null;
  if (task.status === 'TODO') return { label: 'Start', status: 'IN_PROGRESS' };
  if (task.status === 'IN_PROGRESS') return decides ? { label: 'Mark done', status: 'COMPLETED' } : { label: 'Send for review', status: 'REVIEW' };
  return null;
}

/** Who or what a task is for, in one short line: its customer, else its project. */
export const placeOf = (task) => task.customer || task.projects?.name;
