// What happened in a company last week and where it stands now. The page and the Monday alert both use it
// (docs/weekly-summary.md).
const { supabaseAdmin } = require('../config/supabase');
const { withNumbers } = require('./goal-numbers');
const { clock, dayOf, addDays, mondayOf, startOf } = require('./clock');

const DONE_SHOWN = 10;
const HEALTH_ORDER = ['OFF_TRACK', 'AT_RISK', 'ON_TRACK'];

const read = async (query) => {
  const { data, error } = await query;
  if (error) throw error;
  return data;
};

/** The goals that are running, those in trouble first, with how far each moved since `from` (a day). */
const loadGoals = async (companyId, now, from, only) => {
  const objectives = await read(supabaseAdmin.from('objectives').select('*').eq('company_id', companyId)
    .eq('status', 'ACTIVE').order('created_at', { ascending: true }));
  const see = await only(objectives);
  const rank = (goal) => (HEALTH_ORDER.indexOf(goal.progress.health) + 1 || HEALTH_ORDER.length + 1);
  // One that is seen only in part has no story of its own here.
  return (await withNumbers(companyId, objectives, { now, since: from })).filter((g) => see(g) === g).filter((g) => !g.over && !g.waits)
    .map(({ id, title, level, owner_id, period, progress, moved, updated }) => ({ id, title, level, owner_id, period, progress, moved, updated }))
    .sort((a, b) => rank(a) - rank(b));
};

/** When a task was finished. Reports counts the same way. */
const doneAt = (task) => new Date(task.reviewed_at || task.updated_at);

/** `only`: as in goalsToday (utils/day-summary.js). */
const weeklySummary = async (companyId, now = new Date(), only = () => (goal) => goal) => {
  const { today } = clock(now);
  const monday = mondayOf(today);
  const week = { start: addDays(monday, -7), end: addDays(monday, -1) };
  const [weekStart, weekEnd, before] = [week.start, monday, addDays(monday, -14)].map(startOf);

  const TASK = 'id, title, status, deadline, assigned_to';
  const tasks = () => supabaseAdmin.from('tasks').select(TASK).eq('company_id', companyId);
  const since = before.toISOString();
  const [goals, late, dueThisWeek, finished] = await Promise.all([
    loadGoals(companyId, now, week.start, only),
    read(tasks().neq('status', 'COMPLETED').lt('deadline', `${today}T00:00:00Z`).order('deadline', { ascending: true })),
    read(tasks().neq('status', 'COMPLETED').gte('deadline', `${today}T00:00:00Z`).lt('deadline', `${addDays(monday, 7)}T00:00:00Z`)),
    read(supabaseAdmin.from('tasks').select(`${TASK}, reviewed_at, updated_at`).eq('company_id', companyId).eq('status', 'COMPLETED')
      .or(`reviewed_at.gte."${since}",and(reviewed_at.is.null,updated_at.gte."${since}")`)),
  ]);
  const done = finished.filter((t) => doneAt(t) >= weekStart && doneAt(t) < weekEnd).sort((a, b) => doneAt(b) - doneAt(a));
  const doneBefore = finished.filter((t) => doneAt(t) < weekStart).length;

  const ids = [...new Set([...goals.map((g) => g.owner_id), ...[...late, ...done].map((t) => t.assigned_to)].filter(Boolean))];
  const profiles = ids.length ? await read(supabaseAdmin.from('profiles').select('id, name, avatar_url').in('id', ids)) : [];
  const person = (id) => profiles.find((p) => p.id === id) || null;

  const people = new Map();
  late.forEach((t) => people.set(t.assigned_to, [...(people.get(t.assigned_to) || []), { id: t.id, title: t.title, status: t.status, due: dayOf(t.deadline) }]));

  const judged = goals.filter((g) => g.progress?.health);
  return {
    today,
    week,
    goals: goals.map(({ owner_id: ownerId, ...goal }) => ({ ...goal, owner: person(ownerId) })),
    goalCount: judged.length,
    behindCount: judged.filter((g) => g.progress.health !== 'ON_TRACK').length,
    late: [...people].map(([id, list]) => ({ person: person(id), tasks: list })).sort((a, b) => b.tasks.length - a.tasks.length),
    lateCount: late.length,
    dueCount: dueThisWeek.length,
    done: done.slice(0, DONE_SHOWN).map((t) => ({ id: t.id, title: t.title, person: person(t.assigned_to) })),
    doneCount: done.length,
    doneBefore,
  };
};

const tasks = (count) => `${count} ${count === 1 ? 'task' : 'tasks'}`;

/** The summary in one line, or null when there is nothing to tell. */
const inShort = ({ goals, goalCount, behindCount, lateCount, doneCount, dueCount }) => {
  if (!goals.length && !lateCount && !doneCount && !dueCount) return null;
  return [
    goalCount && (behindCount
      ? `${behindCount} of ${goalCount} ${goalCount === 1 ? 'goal' : 'goals'} behind`
      : goalCount === 1 ? 'The goal is on track' : `All ${goalCount} goals on track`),
    lateCount ? `${tasks(lateCount)} late` : 'Nothing late',
    `${tasks(doneCount)} finished`,
  ].filter(Boolean).join('. ').concat('.');
};

module.exports = { weeklySummary, inShort, doneAt };
