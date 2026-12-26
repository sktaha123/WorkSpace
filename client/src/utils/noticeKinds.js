import { AlarmClock, Check, Clock, FileText, Hand, HardDrive, Lightbulb, Mail, MessageSquare, Repeat, Smile, ThumbsDown, TriangleAlert, Undo2, UserMinus, UserPlus } from 'lucide-react';
import { AttendanceIcon, BellIcon, ChatIcon, CompanyIcon, GoalsIcon, LeaveIcon, PeopleIcon, ProjectsIcon, ReportsIcon, ReviewIcon, ShieldIcon, TasksIcon } from '../components/Icons';

// What each notification is about. `name` is the word people read above it, `group` the filter it falls under.
// `tone`: 'ok' it went well, 'warn' it waits for you, 'bad' something is wrong; without one it is only news.
const kind = (group, name, Icon, tone) => ({ group, name, Icon, tone });

const SENT_BACK = kind('TASKS', 'Task', Undo2, 'bad');
const KINDS = {
  TASK_ASSIGNED: kind('TASKS', 'Task', TasksIcon),
  SUBTASK_ASSIGNED: kind('TASKS', 'Task', TasksIcon),
  TASK_COMPLETED: kind('TASKS', 'Task', Check, 'ok'),
  TASK_DUE: kind('TASKS', 'Task', Clock, 'warn'),
  TASK_LATE: kind('TASKS', 'Task', AlarmClock, 'bad'),
  TASK_STUCK: kind('TASKS', 'Task', Hand, 'warn'),
  TASK_REPEAT_PAUSED: kind('TASKS', 'Task', Repeat, 'warn'),
  TASK_REVIEW: kind('TASKS', 'Approval', ReviewIcon, 'warn'),
  TASK_COMMENT_ADDED: kind('TASKS', 'Comment', MessageSquare),
  TASK_SUGGESTED: kind('TASKS', 'Suggestion', Lightbulb, 'warn'),
  SUGGESTION_ACCEPTED: kind('TASKS', 'Suggestion', Lightbulb, 'ok'),
  SUGGESTION_DECLINED: kind('TASKS', 'Suggestion', Lightbulb),
  CUSTOMER_GOOD: kind('TASKS', 'Customer', Smile, 'ok'),
  CUSTOMER_WRONG: kind('TASKS', 'Customer', ThumbsDown, 'bad'),
  PROJECT_COMPLETED: kind('TASKS', 'Project', ProjectsIcon, 'ok'),

  LEAVE_REQUEST: kind('TIME', 'Leave', LeaveIcon, 'warn'),
  LEAVE_APPROVED: kind('TIME', 'Leave', LeaveIcon, 'ok'),
  LEAVE_REJECTED: kind('TIME', 'Leave', LeaveIcon, 'bad'),
  ATTENDANCE_CORRECTED: kind('TIME', 'Attendance', AttendanceIcon),

  JOIN_REQUEST: kind('PEOPLE', 'People', UserPlus, 'warn'),
  JOIN_ACCEPTED: kind('PEOPLE', 'People', UserPlus, 'ok'),
  JOIN_DECLINED: kind('PEOPLE', 'People', UserMinus, 'bad'),
  EMPLOYEE_ADDED: kind('PEOPLE', 'People', UserPlus),
  EMPLOYEE_REMOVED: kind('PEOPLE', 'People', UserMinus),
  ROLE_CHANGED: kind('PEOPLE', 'Role', PeopleIcon),
  FOLLOW_REQUEST: kind('PEOPLE', 'Follower', UserPlus, 'warn'),
  NEW_FOLLOWER: kind('PEOPLE', 'Follower', UserPlus),
  CHAT_GROUP: kind('PEOPLE', 'Chat', ChatIcon),
  COMPANY_INVITATION: kind('PEOPLE', 'Invitation', Mail, 'warn'),
  INVITE: kind('PEOPLE', 'Invitation', Mail, 'warn'), // from before COMPANY_INVITATION
  INVITATION_ACCEPTED: kind('PEOPLE', 'Invitation', Mail, 'ok'),
  INVITATION_REJECTED: kind('PEOPLE', 'Invitation', Mail),

  OKR: kind('COMPANY', 'Goal', GoalsIcon, 'warn'),
  DAY_SUMMARY: kind('COMPANY', 'Report', ReportsIcon),
  WEEKLY_SUMMARY: kind('COMPANY', 'Report', ReportsIcon),
  COMPANY_CLOSED: kind('COMPANY', 'Company', CompanyIcon, 'bad'),
  COMPANY_OPENED: kind('COMPANY', 'Company', CompanyIcon, 'ok'),
  COMPANY_VERIFICATION_SUBMITTED: kind('COMPANY', 'Verification', ShieldIcon, 'warn'),
  COMPANY_VERIFICATION_APPROVED: kind('COMPANY', 'Verification', ShieldIcon, 'ok'),
  COMPANY_VERIFICATION_REJECTED: kind('COMPANY', 'Verification', ShieldIcon, 'bad'),
  STORAGE: kind('COMPANY', 'File space', HardDrive, 'warn'),
  APP_ERROR: kind('COMPANY', 'App problem', TriangleAlert, 'bad'),
};

/** A type this list does not know still gets a fair name. */
export function noticeKind({ type = '', link }) {
  // The server uses one type for work that waits for a manager, and for work that came back to its person.
  if (type === 'TASK_REVIEW' && !link?.includes('verifications')) return SENT_BACK;
  if (KINDS[type]) return KINDS[type];
  if (type.startsWith('TASK')) return kind('TASKS', 'Task', FileText);
  return kind('COMPANY', 'News', BellIcon);
}
