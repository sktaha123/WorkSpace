// Projects and tasks can name the goal they help. A task without its own goal helps its project's goal.
// It moves only a goal that is measured by its work (docs/goal-links.md).
const { supabaseAdmin } = require('../config/supabase');
const { isManager } = require('./roles');
const { manages } = require('./departments');
const { findInCompany } = require('./access');
const { visibleProjectIds } = require('./projects');
const { clock, dayOf } = require('./clock');

const read = async (query) => {
  const { data, error } = await query;
  if (error) throw error;
  return data;
};

/**
 * Checks a goal sent by a form. Returns { value } (undefined when nothing was sent, null for "no goal") or { error }.
 * A link that stays the same is always allowed, so a project can be edited after its goal was archived.
 */
const readGoalLink = async (companyId, sent, current = null) => {
  if (sent === undefined) return { value: undefined };
  if (!sent) return { value: null };
  if (sent === current) return { value: current };
  const goal = await findInCompany('objectives', sent, companyId, 'id, status, cycle_id');
  if (!goal) return { error: 'That goal is not in this company.' };
  if (goal.status === 'ARCHIVED') return { error: 'That goal is archived.' };
  const cycle = goal.cycle_id && await findInCompany('okr_cycles', goal.cycle_id, companyId, 'status');
  if (cycle?.status === 'CLOSED') return { error: 'That goal belongs to a closed cycle.' };
  return { value: goal.id };
};

/** { id: { id, title } } for the given goals of this company. */
const goalsById = async (companyId, ids) => {
  const wanted = [...new Set(ids.filter(Boolean))];
  if (wanted.length === 0) return {};
  const goals = await read(supabaseAdmin.from('objectives').select('id, title').eq('company_id', companyId).in('id', wanted));
  return Object.fromEntries(goals.map((g) => [g.id, g]));
};

/** Adds `goal` to tasks loaded with projects(objective_id): their own, else their project's. */
const withGoals = async (companyId, tasks) => {
  const goalId = (t) => t.objective_id || t.projects?.objective_id;
  const goals = await goalsById(companyId, tasks.map(goalId));
  return tasks.map((t) => ({ ...t, goal: goals[goalId(t)] || null }));
};

/**
 * The work behind a goal. The counts cover all of it; the lists hold only what the caller may open elsewhere:
 * employees see their own tasks (and their department's, when they manage one) and their own projects.
 */
const workBehind = async (req, objectiveId) => {
  const companyId = req.company.id;
  const TASK = 'id, title, status, stage, deadline, assigned_to, project_id';
  const [projects, own] = await Promise.all([
    read(supabaseAdmin.from('projects').select('id, name, progress').eq('company_id', companyId).eq('objective_id', objectiveId)),
    read(supabaseAdmin.from('tasks').select(TASK).eq('company_id', companyId).eq('objective_id', objectiveId)),
  ]);
  const inherited = projects.length === 0 ? [] : await read(supabaseAdmin.from('tasks').select(TASK)
    .eq('company_id', companyId).in('project_id', projects.map((p) => p.id)).is('objective_id', null));
  const tasks = [...own, ...inherited];

  const { today } = clock();
  const isLate = (t) => t.status !== 'COMPLETED' && Boolean(t.deadline) && dayOf(t.deadline) < today;

  const manager = isManager(req);
  const visible = manager || projects.length === 0 ? null : await visibleProjectIds(companyId, req.user.id);
  const mine = tasks.filter((t) => manager || t.assigned_to === req.user.id || manages(req, t.assigned_to));

  const people = [...new Set(mine.map((t) => t.assigned_to).filter(Boolean))];
  const profiles = people.length === 0 ? [] : await read(supabaseAdmin.from('profiles').select('id, name, avatar_url').in('id', people));
  const byId = Object.fromEntries(profiles.map((p) => [p.id, p]));

  return {
    projectCount: projects.length,
    taskCount: tasks.length,
    doneCount: tasks.filter((t) => t.status === 'COMPLETED').length,
    lateCount: tasks.filter(isLate).length,
    projects: projects.filter((p) => !visible || visible.has(p.id)),
    tasks: mine.map((t) => ({ ...t, assignee: byId[t.assigned_to] || null })),
  };
};

module.exports = { readGoalLink, goalsById, withGoals, workBehind };
