// What Home reads and how it orders it. Shared by the manager and employee Home screens.
import API from '../../services/api';
import { withMemory } from '../../services/memory';
import { okrApi } from '../../services/okrApi';
import { formatDate, myLine, needsUpdate, running } from '../../utils/okr';
import { projectPace } from '../../utils/project';
import { addDays } from '../../utils/days';
import { holidayOn } from '../../utils/holidays';
import { placeOf } from '../tasks/taskMeta';
import { GoalsIcon, LeaveIcon, ReviewIcon, TasksIcon } from '../Icons';

const PRIORITY_RANK = { CRITICAL: 0, HIGH: 1, MEDIUM: 2, LOW: 3 };
export const DO_NEXT_LIMIT = 8;

const FEW_TARGETS = 3;

export const dayKey = (date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
export const timeOf = (value) => (value ? new Date(value).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' }) : '');
export const plural = (count, one, many) => `${count} ${count === 1 ? one : many}`;

/** Everything Home shows, from the same endpoints the other screens use. A failed part is null, not empty. `reviews` and `customers`: whether this person
 * approves work, and hears what customers say. Without `goals` those are not read. */
export async function loadHome(companyId, { reviews, customers: answers }, goals = true) {
  const part = (promise) => promise.catch((err) => { console.error('Home:', err); return null; });
  const [tasks, mine, verifications, leaves, attendance, company, objectives, projects, customers, suggestions, holidays] = await Promise.all([
    part(API.get(`/companies/${companyId}/tasks`, { params: { finished: 'recent' } }).then((r) => Object.assign(r.data.tasks || [], { older: r.data.older }))),
    goals ? part(okrApi.getMine(companyId).then((r) => r.keyResults || [])) : [],
    reviews ? part(API.get(`/companies/${companyId}/tasks/verifications/pending`).then((r) => r.data.verifications || [])) : [],
    part(API.get(`/companies/${companyId}/attendance/leaves`).then((r) => r.data.leaves || [])),
    part(API.get(`/companies/${companyId}/attendance`).then((r) => r.data.attendances || [])),
    part(API.get(`/companies/${companyId}`).then((r) => r.data.company?.company_members || [])),
    goals ? part(okrApi.listObjectives(companyId).then((r) => running(r.objectives))) : [],
    part(API.get(`/companies/${companyId}/projects`).then((r) => r.data.projects || [])),
    answers ? part(API.get(`/companies/${companyId}/tasks/receipts`).then((r) => r.data)) : { wrong: [], good: [] },
    part(API.get(`/companies/${companyId}/tasks/suggestions`).then((r) => r.data)),
    part(API.get(`/companies/${companyId}/attendance/holidays`).then((r) => r.data.holidays || [])),
  ]);

  return { tasks, keyResults: mine, verifications, leaves, attendance, members: company, objectives, projects, customers, suggestions, holidays };
}

/** Opens Home: what it showed last time at once, then what is true now. `show` gets each. */
export async function openHome(show, ...about) {
  const asked = { used: false };
  const since = Date.now();
  show(await withMemory(asked, () => loadHome(...about)));
  if (asked.used) show(await withMemory({ since }, () => loadHome(...about)));
}

/** A refresh in which one part failed keeps that part as it was. */
export const mergeHome = (next) => (prev) => (prev ? Object.fromEntries(Object.entries(next).map(([key, value]) => [key, value ?? prev[key]])) : next);

export const HOME_AREAS = ['tasks', 'projects', 'okrs', 'attendance', 'company', 'departments'];

/** What this person should do, most urgent first. `leads`: also the late work of others. */
export function doNext(data, userId, leads, today) {
  const items = [];
  const myTasks = (data.tasks || []).filter((t) => t.assigned_to === userId && t.status !== 'COMPLETED' && t.status !== 'REVIEW');

  myTasks.forEach((task) => {
    const due = task.deadline ? String(task.deadline).slice(0, 10) : null;
    const overdue = due && due < today;
    const rank = overdue ? 0 : due === today ? 1 : 4;
    items.push({
      key: `task-${task.id}`, rank, urgent: rank < 4, icon: TasksIcon, to: '/tasks', state: { openTask: task.id },
      sort: `${due || '9999'}-${PRIORITY_RANK[String(task.priority).toUpperCase()] ?? 2}`,
      title: task.title, task,
      meta: [placeOf(task), overdue ? `Overdue since ${formatDate(due)}` : due === today ? 'Due today' : due ? `Due ${formatDate(due)}` : 'No due date'].filter(Boolean).join(' · '),
      project: task.projects?.name, due, late: overdue, today: due === today,
      tag: overdue ? { text: 'Overdue', className: 'ws-badge-red' } : null,
    });
  });

  (data.keyResults || [])
    .filter((kr) => needsUpdate(kr, kr.objective))
    .forEach((kr) => items.push({
      key: `kr-${kr.id}`, rank: 2, urgent: true, icon: GoalsIcon, keyResult: kr, sort: kr.title,
      title: `Update "${kr.title}"`,
      meta: myLine(kr),
      tag: null,
    }));

  // Late work of the others: whoever runs the team hears of it here, not only in Reports. Stuck work has its own list.
  const teamLate = leads ? (data.tasks || []).filter((t) => t.assigned_to && t.assigned_to !== userId && !t.stuck_reason
    && (t.status === 'TODO' || t.status === 'IN_PROGRESS') && t.deadline && String(t.deadline).slice(0, 10) < today) : [];
  if (teamLate.length) {
    const nameOf = (id) => data.members?.find((m) => m.user_id === id)?.profiles?.name;
    items.push({
      key: 'team-late', rank: 2, urgent: true, icon: TasksIcon, to: '/tasks', state: { scope: 'ALL' }, sort: '',
      title: `${plural(teamLate.length, 'late task', 'late tasks')} in the team`,
      meta: [...new Set(teamLate.map((t) => t.assigned_to))].map(nameOf).filter(Boolean).slice(0, 3).join(', '),
      tag: null,
    });
  }

  const reviews = (data.verifications || []).filter((t) => t.can_decide !== false);
  if (reviews.length) {
    items.push({
      key: 'reviews', rank: 3, urgent: true, icon: ReviewIcon, to: '/verifications', sort: '',
      title: `Review ${plural(reviews.length, 'task', 'tasks')}`,
      meta: reviews.slice(0, 2).map((t) => t.title).join(', '),
      tag: null,
    });
  }

  const pendingLeaves = (data.leaves || []).filter((l) => l.user_id !== userId && l.can_decide);
  if (pendingLeaves.length) {
    items.push({
      key: 'leaves', rank: 3, urgent: true, icon: LeaveIcon, to: '/leaves', sort: '',
      title: `Decide ${plural(pendingLeaves.length, 'leave request', 'leave requests')}`,
      meta: pendingLeaves.slice(0, 3).map((l) => l.profiles?.name).filter(Boolean).join(', '),
      tag: null,
    });
  }

  return items.sort((a, b) => a.rank - b.rank || a.sort.localeCompare(b.sort));
}

/**
 * What today asks for, at most three. Whoever runs the company sees its goals as a whole, everyone else their own part.
 */
export function todayTargets(data, runsCompany) {
  const mine = data.keyResults || [];
  const row = (keyResult, goal, today) => ({ key: keyResult.id, title: goal.title, to: `/okrs/${goal.id}`, keyResult, today });
  const whole = runsCompany ? (data.objectives || []).filter((g) => g.level === 'COMPANY' && g.status === 'ACTIVE')
    .flatMap((g) => (g.keyResults || []).filter((k) => k.today).map((k) => row({ ...k, canAdd: mine.some((m) => m.id === k.id && m.canAdd) }, g, k.today))) : [];
  // Someone with a part in a goal is asked for that part only.
  const own = mine.filter((k) => k.objective.status === 'ACTIVE' && !whole.some((w) => w.key === k.id))
    .map((k) => row(k, k.objective, k.share ? k.share.today : k.today)).filter((r) => r.today);
  return [...whole, ...own].slice(0, FEW_TARGETS);
}

/** The numbers this person can add to or update, their own part first, without those of today's target. */
export const myNumbers = (data, targets = []) => (data.keyResults || []).filter((kr) => (kr.canAdd || kr.canCheckin) && !targets.some((t) => t.key === kr.id))
  .sort((a, b) => Boolean(b.share) - Boolean(a.share)).map((keyResult) => ({ keyResult, note: myLine(keyResult) }));

/** What this person finished or sent for review today: their part of the day that is done. */
export const doneToday = (tasks, userId, today) => (tasks || []).filter((t) => {
  if (t.assigned_to !== userId || (t.status !== 'COMPLETED' && t.status !== 'REVIEW')) return false;
  const at = t.submitted_at || t.reviewed_at || t.updated_at;
  return Boolean(at) && dayKey(new Date(at)) === today;
}).length;

/** { today, tomorrow }: the names of the holidays, when the company is closed then. */
export const closedDays = (holidays, today) => ({ today: holidayOn(holidays, today), tomorrow: holidayOn(holidays, addDays(today, 1)) });

/** Today in one sentence. `left` is what still needs this person today. */
export const dayNote = (done, left) => {
  if (done && left) return `${done} done today, ${left} to go.`;
  if (done) return `${done} done today. Nothing else is due.`;
  return left ? `${plural(left, 'thing needs', 'things need')} you today.` : 'Nothing is urgent today.';
};

/** Tasks of other people who cannot go on, longest first. */
export const stuckTasks = (data, userId) => (data.tasks || [])
  .filter((t) => t.stuck_reason && t.assigned_to !== userId)
  .sort((a, b) => String(a.stuck_at).localeCompare(String(b.stuck_at)));

/** Of all the company's projects, those this person is on. Finished ones come last. */
export const myProjects = (projects, userId) => projects && projects
  .filter((p) => p.created_by === userId || (p.members || []).some((m) => m.user_id === userId))
  .sort((a, b) => (projectPace(a).pace === 'DONE') - (projectPace(b).pace === 'DONE'));
