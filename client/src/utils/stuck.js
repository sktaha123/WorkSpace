import { AttendanceIcon, AwayIcon, BoxIcon, HelpIcon } from '../components/Icons';

// Why someone cannot go on with a task. The ids match server/controllers/stuck.controller.js.
export const STUCK_REASONS = [
  { id: 'MATERIAL', label: 'Material or tool is missing', icon: BoxIcon },
  { id: 'CUSTOMER', label: 'The customer is not there', icon: AwayIcon },
  { id: 'HELP', label: 'I need help', about: 'Needs help', icon: HelpIcon },
  { id: 'TIME', label: 'I need more time', about: 'Needs more time', icon: AttendanceIcon },
];

/** The reason as others read it, or '' when the task is not stuck. */
export const stuckText = (task) => {
  if (!task.stuck_reason) return '';
  const reason = STUCK_REASONS.find((r) => r.id === task.stuck_reason);
  return reason ? reason.about || reason.label : task.stuck_note || 'Something else';
};
