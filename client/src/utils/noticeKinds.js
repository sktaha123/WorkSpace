import {
  AlarmClock, Banknote, BarChart3, Bell, Building2, CalendarDays, Check, ClipboardList, Clock, Eye, Hand, HardDrive, Hash, Lightbulb, Mail, MessageSquare, Pause, Shield, Target,
  ThumbsDown, ThumbsUp, TriangleAlert, Undo2, UserMinus, UserPlus, X,
} from 'lucide-react';

// The small mark on the picture of a notification: [icon, tone]. 'ok' it went well, 'warn' it waits for someone,
// 'bad' something is wrong, and without a tone it is only news.
const KINDS = {
  TASK_ASSIGNED: [ClipboardList], SUBTASK_ASSIGNED: [ClipboardList], TASK_COMPLETED: [Check, 'ok'], PROJECT_COMPLETED: [Check, 'ok'],
  TASK_DUE: [Clock, 'warn'], TASK_LATE: [AlarmClock, 'bad'], TASK_STUCK: [Hand, 'warn'], TASK_REPEAT_PAUSED: [Pause, 'warn'],
  TASK_REVIEW: [Eye, 'warn'], TASK_COMMENT_ADDED: [MessageSquare],
  TASK_SUGGESTED: [Lightbulb, 'warn'], SUGGESTION_ACCEPTED: [Lightbulb, 'ok'], SUGGESTION_DECLINED: [Lightbulb],
  CUSTOMER_GOOD: [ThumbsUp, 'ok'], CUSTOMER_WRONG: [ThumbsDown, 'bad'],
  LEAVE_REQUEST: [CalendarDays, 'warn'], LEAVE_APPROVED: [CalendarDays, 'ok'], LEAVE_REJECTED: [CalendarDays, 'bad'], ATTENDANCE_CORRECTED: [Clock],
  JOIN_REQUEST: [UserPlus, 'warn'], JOIN_ACCEPTED: [Check, 'ok'], JOIN_DECLINED: [X, 'bad'], EMPLOYEE_ADDED: [UserPlus], EMPLOYEE_REMOVED: [UserMinus],
  ROLE_CHANGED: [Shield], FOLLOW_REQUEST: [UserPlus, 'warn'], INVITE: [UserPlus, 'warn'], NEW_FOLLOWER: [UserPlus], CHAT_GROUP: [MessageSquare],
  COMPANY_INVITATION: [Mail, 'warn'], INVITATION_ACCEPTED: [Check, 'ok'], INVITATION_REJECTED: [X],
  OKR: [Target, 'warn'], DAY_SUMMARY: [BarChart3], WEEKLY_SUMMARY: [BarChart3], COMPANY_CLOSED: [Building2, 'bad'], COMPANY_OPENED: [Building2, 'ok'],
  COMPANY_VERIFICATION_SUBMITTED: [Shield, 'warn'], COMPANY_VERIFICATION_APPROVED: [Shield, 'ok'], COMPANY_VERIFICATION_REJECTED: [Shield, 'bad'],
  PAY: [Banknote, 'ok'], COUNT_CHECK: [Hash, 'warn'], COUNT_CHANGED: [Hash],
  STORAGE: [HardDrive, 'warn'], APP_ERROR: [TriangleAlert, 'bad'],
};

/** The categories of the notifications page. Every type above belongs to one. */
export const CATEGORIES = [
  {
    value: 'tasks', label: 'Tasks', types: [
      'TASK_ASSIGNED', 'SUBTASK_ASSIGNED', 'TASK_COMPLETED', 'PROJECT_COMPLETED', 'TASK_DUE', 'TASK_LATE', 'TASK_STUCK', 'TASK_REPEAT_PAUSED',
      'TASK_REVIEW', 'TASK_COMMENT_ADDED', 'TASK_SUGGESTED', 'SUGGESTION_ACCEPTED', 'SUGGESTION_DECLINED',
    ],
  },
  { value: 'customers', label: 'Customers', types: ['CUSTOMER_GOOD', 'CUSTOMER_WRONG'] },
  { value: 'time', label: 'Time and pay', types: ['LEAVE_REQUEST', 'LEAVE_APPROVED', 'LEAVE_REJECTED', 'ATTENDANCE_CORRECTED', 'PAY', 'COUNT_CHECK', 'COUNT_CHANGED'] },
  {
    value: 'people', label: 'People', types: [
      'JOIN_REQUEST', 'JOIN_ACCEPTED', 'JOIN_DECLINED', 'EMPLOYEE_ADDED', 'EMPLOYEE_REMOVED', 'ROLE_CHANGED', 'FOLLOW_REQUEST', 'INVITE', 'NEW_FOLLOWER',
      'CHAT_GROUP', 'COMPANY_INVITATION', 'INVITATION_ACCEPTED', 'INVITATION_REJECTED',
    ],
  },
  {
    value: 'company', label: 'Company', types: [
      'OKR', 'DAY_SUMMARY', 'WEEKLY_SUMMARY', 'COMPANY_CLOSED', 'COMPANY_OPENED', 'COMPANY_VERIFICATION_SUBMITTED', 'COMPANY_VERIFICATION_APPROVED',
      'COMPANY_VERIFICATION_REJECTED', 'STORAGE', 'APP_ERROR',
    ],
  },
];

export function noticeKind({ type, link }) {
  // One type on the server for work that waits for a manager, and for work that came back to its person.
  if (type === 'TASK_REVIEW' && !link?.includes('verifications')) return [Undo2, 'bad'];
  if (type === 'ROLE_CHANGED' && link?.startsWith('/users/')) return KINDS.NEW_FOLLOWER; // how follows were saved before
  return KINDS[type] || [Bell];
}

// Of these the message is a whole sentence. Of the others it only adds to the title.
const SENTENCES = /^(TASK_ASSIGNED|SUBTASK_ASSIGNED|TASK_COMPLETED|TASK_REVIEW|LEAVE_|ATTENDANCE_|INVIT|COMPANY_INVITATION|ROLE_CHANGED|NEW_FOLLOWER|FOLLOW_|EMPLOYEE_|COMPANY_VERIFICATION_|STORAGE|PAY|COUNT_)/;

/** What to write: { bold, text }. Bold is who did it, or what happened when nobody did. */
export function noticeWords({ type, title, message, actor, meta }) {
  if (!message) return { bold: '', text: title };
  const names = [meta?.who, actor?.name, actor?.name?.replace(/ \(left\)$/, ''), actor?.username].filter(Boolean);
  const who = names.find((name) => message.startsWith(`${name} `));
  if (who) return { bold: who, text: message.slice(who.length) };
  if (SENTENCES.test(type) && !/^['"]/.test(message)) return { bold: '', text: message };
  return { bold: title, text: `: ${message}` };
}
