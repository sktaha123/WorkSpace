// How long finished work has waited for a decision. Same start and 48 hour limit as Reports (dashboard.controller.js).
const HOUR = 3600000;

export const WAIT = {
  NEW: { label: 'Under a day', bar: 'bg-fg-2' },
  DAY: { label: '1 to 2 days', bar: 'bg-warn' },
  LATE: { label: 'Over 2 days', bar: 'bg-bad' },
};

export const sentAt = (task) => Date.parse(task.submitted_at || task.updated_at);

export function waitOf(task, now = Date.now()) {
  const hours = Math.max(0, (now - sentAt(task)) / HOUR) || 0;
  const days = Math.floor(hours / 24);
  const text = hours < 1 ? 'Sent just now' : hours < 24 ? `Waiting ${Math.floor(hours)} h` : `Waiting ${days} ${days === 1 ? 'day' : 'days'}`;
  return { key: hours > 48 ? 'LATE' : hours >= 24 ? 'DAY' : 'NEW', text };
}
