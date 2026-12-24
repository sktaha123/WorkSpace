// How a project is doing against its deadline. Display only: the same comparison the pace bar draws.
const DAY = 86400000;

export const PROJECT_PACE = {
  OVERDUE: { label: 'Overdue', bar: 'bg-bad', text: 'text-bad' },
  BEHIND: { label: 'Behind', bar: 'bg-warn', text: 'text-warn' },
  ON_PACE: { label: 'On pace', bar: 'bg-ok', text: 'text-ok' },
  NO_DATE: { label: 'No deadline', bar: 'bg-fg-3', text: 'text-fg-3' },
  DONE: { label: 'Done', bar: 'bg-fg-2', text: 'text-fg-2' },
};

export function projectPace(project, now = Date.now()) {
  const progress = Math.round(Number(project.calculatedProgress || project.progress || 0));
  const deadline = project.due_date || project.deadline;
  const start = project.created_at;
  const elapsed = deadline && start
    ? Math.max(0, Math.min(100, ((now - new Date(start)) / Math.max(DAY, new Date(deadline) - new Date(start))) * 100))
    : null;
  const late = Boolean(deadline) && progress < 100 && String(deadline).slice(0, 10) < new Date(now).toLocaleDateString('en-CA');
  const pace = progress >= 100 ? 'DONE' : late ? 'OVERDUE' : elapsed === null ? 'NO_DATE' : progress >= Math.round(elapsed) ? 'ON_PACE' : 'BEHIND';
  return { progress, deadline, start, elapsed, late, pace };
}

/** Projects store priority in upper case. */
export const PRIORITY_LABELS = { CRITICAL: 'Critical', HIGH: 'High', MEDIUM: 'Medium', LOW: 'Low' };

/** The year is said only when it is another one. */
export const shortDate = (value) => {
  const date = new Date(value);
  return date.toLocaleDateString(undefined, { day: 'numeric', month: 'short', ...(date.getFullYear() !== new Date().getFullYear() && { year: 'numeric' }) });
};
