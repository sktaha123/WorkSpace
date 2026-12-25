// What happened in a company last week and where it stands now. The page and the Monday alert both use it
// (docs/weekly-summary.md).
const { supabaseAdmin } = require('../config/supabase');
const { clock, dayOf, addDays, mondayOf, startOf } = require('./clock');

const DONE_SHOWN = 10;
const HEALTH_ORDER = ['OFF_TRACK', 'AT_RISK', 'ON_TRACK'];

const read = async (query) => {
  const { data, error } = await query;
  if (error) throw error;
  return data;
};

/** The active cycle that contains today, else the newest active one. Goals opens on the same one. */
const currentCycle = async (companyId, today) => {
  const cycles = await read(supabaseAdmin.from('okr_cycles').select('id, name, start_date, end_date')
    .eq('company_id', companyId).eq('status', 'ACTIVE').order('start_date', { ascending: false }));
  return cycles.find((c) => c.start_date <= today && today <= c.end_date) || cycles[0] || null;
};

// The formula of the view key_result_progress (migration 14), for a value from the past.
const percent = (kr, value) => Math.max(0, Math.min(100, ((value - kr.start_value) / (kr.target_value - kr.start_value)) * 100));

/** { objectiveId: { moved, updated } }: points gained since `from`, and whether anyone checked in since then. */
const movement = async (companyId, objectiveIds, from) => {
  const [keyResults, checkins] = await Promise.all([
    read(supabaseAdmin.from('key_results').select('id, objective_id, weight, start_value, target_value, current_value')
      .eq('company_id', companyId).in('objective_id', objectiveIds)),
    read(supabaseAdmin.from('okr_checkins').select('key_result_id').eq('company_id', companyId).gte('created_at', from)),
  ]);
  const updated = new Set(checkins.map((c) => c.key_result_id));
  const before = Object.fromEntries(await Promise.all(keyResults.filter((kr) => updated.has(kr.id)).map(async (kr) => {
    const [last] = await read(supabaseAdmin.from('okr_checkins').select('value').eq('key_result_id', kr.id)
      .lt('created_at', from).order('created_at', { ascending: false }).limit(1));
    return [kr.id, last ? last.value : kr.start_value];
  })));

  const goals = {};
  for (const kr of keyResults) {
    const goal = goals[kr.objective_id] ||= { weight: 0, gained: 0, updated: false };
    goal.weight += Number(kr.weight);
    if (updated.has(kr.id)) {
      goal.updated = true;
      goal.gained += Number(kr.weight) * (percent(kr, kr.current_value) - percent(kr, before[kr.id]));
    }
  }
  return Object.fromEntries(Object.entries(goals).map(([id, g]) => [id, { moved: Math.round(g.gained / g.weight), updated: g.updated }]));
};

const loadGoals = async (companyId, today, from) => {
  const cycle = await currentCycle(companyId, today);
  if (!cycle) return { cycle: null, goals: [] };
  const [objectives, progress] = await Promise.all([
    read(supabaseAdmin.from('objectives').select('id, title, level, owner_id').eq('company_id', companyId)
      .eq('cycle_id', cycle.id).eq('status', 'ACTIVE').order('created_at', { ascending: true })),
    read(supabaseAdmin.from('objective_progress').select('objective_id, key_result_count, progress_pct, elapsed_pct, health')
      .eq('company_id', companyId).eq('cycle_id', cycle.id)),
  ]);
  if (!objectives.length) return { cycle, goals: [] };
  const moves = await movement(companyId, objectives.map((o) => o.id), from);
  const byId = Object.fromEntries(progress.map((p) => [p.objective_id, p]));
  const rank = (goal) => (HEALTH_ORDER.indexOf(goal.progress?.health) + 1 || HEALTH_ORDER.length + 1);
  const goals = objectives
    .map((o) => ({ ...o, progress: byId[o.id] || null, moved: 0, updated: false, ...moves[o.id] }))
    .sort((a, b) => rank(a) - rank(b));
  return { cycle, goals };
};

/** When a task was finished. Reports counts the same way. */
const doneAt = (task) => new Date(task.reviewed_at || task.updated_at);

const weeklySummary = async (companyId, now = new Date()) => {
  const { today } = clock(now);
  const monday = mondayOf(today);
  const week = { start: addDays(monday, -7), end: addDays(monday, -1) };
  const [weekStart, weekEnd, before] = [week.start, monday, addDays(monday, -14)].map(startOf);

  const TASK = 'id, title, status, deadline, assigned_to';
  const tasks = () => supabaseAdmin.from('tasks').select(TASK).eq('company_id', companyId);
  const since = before.toISOString();
  const [{ cycle, goals }, late, dueThisWeek, finished] = await Promise.all([
    loadGoals(companyId, today, weekStart.toISOString()),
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
    cycle,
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
