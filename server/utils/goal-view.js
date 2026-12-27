// Who sees which goals (docs/goals.md). Goals about money are for whoever has GOALS_MONEY, and for whoever runs or owns
// the goal. Someone with a part in one sees that part and nothing of the rest. Everything else is open to all.
const { supabaseAdmin } = require('../config/supabase');
const { actorRole, can } = require('./roles');
const { canManageObjective } = require('./okr');
const { summarise } = require('./goal-math');

const MONEY = /[₹$€£]|\b(rs|inr|usd|eur|gbp|rupees?|dollars?|euros?)\b/i;
const isMoney = ({ source, unit }) => source === 'SALES' || MONEY.test(unit || '');

const read = async (query) => {
  const { data, error } = await query;
  if (error) throw error;
  return data || [];
};

/** The role utils/okr.js goes by. Whoever has GOALS_COMPANY counts as an Admin there, and an Admin without it as a Manager. */
const goalRole = (req) => {
  const role = actorRole(req);
  if (role === 'OWNER' || role === 'EMPLOYEE') return role;
  return can(req, 'GOALS_COMPANY') ? 'ADMIN' : 'MANAGER';
};

/** Who the caller is for permission checks: role plus the departments they manage. */
const getContext = async (req) => {
  const role = goalRole(req);
  const managed = new Set((await read(supabaseAdmin.from('departments').select('id').eq('company_id', req.company.id).eq('manager_id', req.user.id))).map((d) => d.id));
  if (role === 'MANAGER' && req.membership?.department_id) managed.add(req.membership.department_id);
  return { role, userId: req.user.id, managedDepartmentIds: managed };
};

/** A number cut down to one person's part, as if that were all of it. */
const partOf = (k, share) => ({
  ...k, mine_only: true, start_value: 0, current_value: share.value, target_value: share.target, past_targets: [], today: share.today, shares: [share],
  progress: Object.fromEntries(['value', 'target', 'expected', 'need_per_day', 'forecast', 'progress_pct', 'health'].map((key) => [key, share[key] ?? null])),
});

/** What someone without the right to money goals sees of one from withNumbers, or null for nothing. */
const cutDown = (goal, userId) => {
  const kept = goal.keyResults.map((k) => {
    if (!isMoney(k) || k.owner_id === userId) return k;
    const share = k.shares.find((s) => s.user_id === userId);
    return share ? partOf(k, share) : null;
  }).filter(Boolean);
  if (!kept.length) return null;
  const pace = goal.progress.elapsed_pct === null ? null : { elapsed: goal.progress.elapsed_pct };
  const whole = kept[0] === goal.keyResults[0]; // the periods before are about the first number
  return { ...goal, keyResults: kept, progress: summarise(goal, kept, pace), ...(goal.earlier && { earlier: whole ? goal.earlier : [] }) };
};

/**
 * What this person may see of these goals: a function from a goal of withNumbers to what they get, or null.
 * `goals` need owner_id, level and department_id.
 */
const goalViewer = async (req, goals) => {
  if (can(req, 'GOALS_MONEY') || !goals.length) return (goal) => goal;
  const owners = [...new Set(goals.filter((g) => g.level === 'INDIVIDUAL').map((g) => g.owner_id).filter(Boolean))];
  const [ctx, members] = await Promise.all([
    getContext(req),
    owners.length ? read(supabaseAdmin.from('company_members').select('user_id, department_id').eq('company_id', req.company.id).in('user_id', owners)) : [],
  ]);
  const departmentOf = new Map(members.map((m) => [m.user_id, m.department_id]));
  return (goal) => {
    if (!goal.keyResults.some(isMoney)) return goal;
    if (goal.owner_id === req.user.id || canManageObjective(ctx, goal, departmentOf.get(goal.owner_id))) return goal;
    return cutDown(goal, req.user.id);
  };
};

const HIDDEN = 'A money goal';

/** { id: { id, title } } for goals that are only named somewhere. One this person may not open has no name: `hidden`. */
const goalNames = async (req, ids) => {
  const wanted = [...new Set(ids.filter(Boolean))];
  if (!wanted.length) return {};
  const goals = (await read(supabaseAdmin.from('objectives').select('id, title, owner_id, level, department_id, numbers:key_results(source, unit, owner_id, shares:goal_shares(user_id))')
    .eq('company_id', req.company.id).in('id', wanted))).map(({ numbers = [], ...g }) => ({ ...g, keyResults: numbers, progress: { elapsed_pct: null } }));
  const see = await goalViewer(req, goals.filter((g) => g.keyResults.some(isMoney)));
  const mine = (g) => g.keyResults.some((k) => !isMoney(k) || k.owner_id === req.user.id || k.shares.some((s) => s.user_id === req.user.id));
  return Object.fromEntries(goals.map((g) => {
    const open = !g.keyResults.some(isMoney) || mine(g) || Boolean(see(g));
    return [g.id, open ? { id: g.id, title: g.title } : { id: g.id, title: HIDDEN, hidden: true }];
  }));
};

module.exports = { isMoney, goalRole, getContext, cutDown, goalViewer, goalNames };
