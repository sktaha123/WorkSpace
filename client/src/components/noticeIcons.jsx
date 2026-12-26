import {
  AlertCircle, BarChart3, Bell, Building2, CalendarDays, CheckCircle2, Clock, FileText, Mail, MessageSquare, Search, ShieldCheck, UserPlus,
} from 'lucide-react';

const TASKS = [
  [FileText, ['TASK_REPEAT_PAUSED', 'TASK_SUGGESTED', 'SUGGESTION_ACCEPTED', 'SUGGESTION_DECLINED', 'TASK_ASSIGNED', 'SUBTASK_ASSIGNED']],
  [CheckCircle2, ['TASK_COMPLETED', 'CUSTOMER_GOOD']],
  [Clock, ['TASK_DUE', 'TASK_LATE', 'TASK_STUCK']],
  [Search, ['TASK_REVIEW']],
  [MessageSquare, ['TASK_COMMENT_ADDED']],
  [AlertCircle, ['CUSTOMER_WRONG']],
];
const COMPANY = [
  [Mail, ['COMPANY_INVITATION', 'INVITATION_ACCEPTED', 'INVITATION_REJECTED']],
  [UserPlus, ['JOIN_REQUEST', 'JOIN_ACCEPTED', 'JOIN_DECLINED', 'EMPLOYEE_ADDED', 'EMPLOYEE_REMOVED', 'ROLE_CHANGED', 'FOLLOW_REQUEST', 'NEW_FOLLOWER', 'CHAT_GROUP']],
  [Building2, ['COMPANY_CLOSED', 'COMPANY_OPENED']],
];
const OTHERS = [
  [CheckCircle2, ['PROJECT_COMPLETED']],
  [BarChart3, ['DAY_SUMMARY', 'WEEKLY_SUMMARY']],
  [ShieldCheck, ['COMPANY_VERIFICATION_SUBMITTED', 'COMPANY_VERIFICATION_APPROVED']],
  [AlertCircle, ['COMPANY_VERIFICATION_REJECTED', 'APP_ERROR']],
];
const typesOf = (groups) => new Set(groups.flatMap(([, types]) => types));
const ICONS = Object.fromEntries([...TASKS, ...COMPANY, ...OTHERS].flatMap(([Icon, types]) => types.map((type) => [type, Icon])));

export const TASK_NOTICES = typesOf(TASKS);
export const PEOPLE_NOTICES = typesOf(COMPANY);

export default function NoticeIcon({ type }) {
  const Icon = ICONS[type] || (/LEAVE|ATTENDANCE/.test(type) ? CalendarDays : Bell);
  return <Icon className="h-4 w-4 shrink-0 text-fg-3" aria-hidden="true" />;
}
