// Goals (docs/goals.md). Structure and integrity live in the database (migrations 13, 14 and 52), who may do what in
// utils/okr.js, and where a goal stands in utils/goal-numbers.js. This file wires requests to them.
const { supabaseAdmin } = require('../config/supabase');
const { can } = require('../utils/roles');
const { goalRole, getContext, goalViewer, goalNames } = require('../utils/goal-view');
const { isUuid } = require('../utils/input');
const { tell } = require('../utils/notify');
const { findInCompany, areActiveMembers, departmentInCompany } = require('../utils/access');
const { workBehind } = require('../utils/goals');
const { withNumbers, lastThirtyDays, SPLIT_SOURCES } = require('../utils/goal-numbers');
const { periodOf } = require('../utils/goal-math');
const { readList, MAX_LISTS } = require('./checklist.controller');
const { readService, bringBack, MOST: MAX_SERVICES } = require('./service.controller');
const { CURRENCIES, readStages, readFields } = require('../config/work');
const { clock, addDays } = require('../utils/clock');
const {
  LEVELS, OBJECTIVE_STATUSES, KR_TYPES, SOURCES,
  canManageObjective, canCheckin, canAdd, mutationBlock,
  validateCycle, validateTime, validateShares, validateEntry, validateObjectiveFields, validateKeyResultFields, validateCheckinValue,
} = require('../utils/okr');

const LIST_LIMIT = 500;
const ENTRIES_SHOWN = 200;
const LATE_ENTRY_DAYS = 7; // an amount from a period that just ended can still be added this long
const bad = (res, message, status = 400) => res.status(status).json({ success: false, message });
const notFound = (res, what) => bad(res, `${what} not found.`, 404);

/** Maps database errors to safe client messages. Our triggers raise readable 23514 messages. */
function dbFail(res, error, fallback) {
  if (error?.code === '23514') {
    const message = /violates check constraint/.test(error.message || '') ? 'A value is outside the allowed range.' : error.message;
    return bad(res, message);
  }
  if (error?.code === '23505') return bad(res, 'An item with that name already exists.', 409);
  if (error?.code === '23503') return bad(res, 'This item is still referenced by other records.', 409);
  console.error(`${fallback}:`, error?.message || error);
  return bad(res, fallback, 500);
}

const handler = (fallback, fn) => async (req, res) => {
  try { await fn(req, res); } catch (error) { dbFail(res, error, fallback); }
};

// Best-effort audit trail; never fails the request.
async function logActivity(req, action, details) {
  try {
    await supabaseAdmin.from('activity_logs').insert({ company_id: req.company.id, user_id: req.user.id, action, details: String(details).slice(0, 500) });
  } catch { /* non-fatal */ }
}

async function notify(req, userId, title, message, link) {
  if (!userId || userId === req.user.id) return;
  await tell(req.io, [userId], { company_id: req.company.id, title, message, type: 'OKR', link });
}

async function memberDepartment(req, userId) {
  if (!userId) return null;
  const { data, error } = await supabaseAdmin.from('company_members').select('department_id').eq('company_id', req.company.id).eq('user_id', userId).maybeSingle();
  if (error) throw error;
  return data?.department_id || null;
}

async function profilesById(ids) {
  const list = [...new Set(ids.filter(Boolean))];
  if (list.length === 0) return {};
  const { data, error } = await supabaseAdmin.from('profiles').select('id, name, avatar_url').in('id', list);
  if (error) throw error;
  return Object.fromEntries((data || []).map((p) => [p.id, p]));
}

const loadObjective = (req, id) => findInCompany('objectives', id, req.company.id);
const loadCycle = async (req, id) => id && findInCompany('okr_cycles', id, req.company.id);

/** Loads key result + objective + cycle (null when the goal has its own dates) for a key-result route, or sends 404. */
async function loadKeyResultChain(req, res, id) {
  const keyResult = await findInCompany('key_results', id, req.company.id);
  if (!keyResult) { notFound(res, 'That number'); return null; }
  const objective = await loadObjective(req, keyResult.objective_id);
  const cycle = objective ? await loadCycle(req, objective.cycle_id) : null;
  if (!objective || (objective.cycle_id && !cycle)) { notFound(res, 'That number'); return null; }
  return { keyResult, objective, cycle };
}

// ---------------------------------------------------------------- cycles

exports.listCycles = handler('Failed to load cycles.', async (req, res) => {
  const { data, error } = await supabaseAdmin.from('okr_cycles').select('*').eq('company_id', req.company.id).order('start_date', { ascending: false });
  if (error) throw error;
  res.json({ success: true, cycles: data });
});

exports.createCycle = handler('Failed to create the cycle.', async (req, res) => {
  const v = validateCycle(req.body || {});
  if (v.error) return bad(res, v.error);
  const { data, error } = await supabaseAdmin.from('okr_cycles').insert({ ...v.value, company_id: req.company.id, created_by: req.user.id }).select().single();
  if (error) throw error;
  await logActivity(req, 'OKR_CYCLE_CREATED', data.name);
  res.status(201).json({ success: true, cycle: data });
});

exports.updateCycle = handler('Failed to update the cycle.', async (req, res) => {
  const cycle = await loadCycle(req, req.params.cycleId);
  if (!cycle) return notFound(res, 'Cycle');
  const block = mutationBlock({ role: goalRole(req) }, cycle, null);
  if (block) return bad(res, block, 403);
  const v = validateCycle(req.body || {}, cycle);
  if (v.error) return bad(res, v.error);
  const { data, error } = await supabaseAdmin.from('okr_cycles').update(v.value).eq('id', cycle.id).eq('company_id', req.company.id).select().single();
  if (error) throw error;
  await logActivity(req, 'OKR_CYCLE_UPDATED', data.name);
  res.json({ success: true, cycle: data });
});

exports.closeCycle = handler('Failed to close the cycle.', async (req, res) => {
  const cycle = await loadCycle(req, req.params.cycleId);
  if (!cycle) return notFound(res, 'Cycle');
  if (cycle.status === 'CLOSED') return bad(res, 'This cycle is already closed.', 409);
  const { data, error } = await supabaseAdmin.from('okr_cycles').update({ status: 'CLOSED', closed_at: new Date().toISOString() }).eq('id', cycle.id).eq('company_id', req.company.id).select().single();
  if (error) throw error;
  await logActivity(req, 'OKR_CYCLE_CLOSED', data.name);
  res.json({ success: true, cycle: data });
});

// ---------------------------------------------------------------- goals

/** One goal with where it stands, or null. */
const standing = async (companyId, objective, options) => (await withNumbers(companyId, [objective], options))[0];
/** What a check-in screen shows as "now". */
const shown = ({ shares, ...keyResult }) => ({ ...keyResult, current_value: keyResult.progress.value ?? keyResult.current_value });
/** The part that is this person's own, with how it is going. */
const shareOf = (keyResult, userId) => keyResult.shares.find((x) => x.user_id === userId) || null;

/** Tells the owner when a goal gets there, or slips behind (D15). */
async function tellOwner(req, before, after) {
  const link = `/okrs/${after.id}`;
  const { progress } = after;
  if (after.keyResults.some((k) => k.aim === 'REACH') && before.progress.progress_pct < 100 && progress.progress_pct >= 100) {
    return notify(req, after.owner_id, 'Goal reached', `"${after.title}" is done.`, link);
  }
  if (['AT_RISK', 'OFF_TRACK'].includes(progress.health) && before.progress.health !== progress.health) {
    return notify(req, after.owner_id, 'Goal needs attention',
      `"${after.title}" is now ${progress.health === 'AT_RISK' ? 'a little off' : 'off track'}${progress.elapsed_pct === null ? '' : ` (${Math.round(progress.progress_pct)}% done, ${Math.round(progress.elapsed_pct)}% of the time gone)`}.`, link);
  }
  return null;
}

/**
 * Time of the latest check-in per key result (null when there is none), for the "needs update" indicator.
 * One indexed lookup per key result (okr_checkins is indexed on key_result_id, created_at desc), run in small
 * parallel batches, because PostgREST cannot group. An objective has at most 10 key results.
 */
async function lastCheckins(keyResultIds) {
  const out = {};
  for (let i = 0; i < keyResultIds.length; i += 20) {
    await Promise.all(keyResultIds.slice(i, i + 20).map(async (id) => {
      const { data, error } = await supabaseAdmin.from('okr_checkins').select('created_at').eq('key_result_id', id).order('created_at', { ascending: false }).limit(1);
      if (error) throw error;
      out[id] = data?.[0]?.created_at || null;
    }));
  }
  return out;
}

exports.listObjectives = handler('Failed to load goals.', async (req, res) => {
  const { cycle, level, department, owner, status } = req.query;
  if (cycle !== undefined && !isUuid(cycle)) return bad(res, 'Invalid cycle.');
  if (department !== undefined && !isUuid(department)) return bad(res, 'Invalid department.');
  if (level !== undefined && !LEVELS.includes(level)) return bad(res, `Level must be one of: ${LEVELS.join(', ')}.`);
  if (status !== undefined && !OBJECTIVE_STATUSES.includes(status)) return bad(res, `Status must be one of: ${OBJECTIVE_STATUSES.join(', ')}.`);
  const ownerId = owner === 'me' ? req.user.id : owner;
  if (ownerId !== undefined && !isUuid(ownerId)) return bad(res, 'Invalid owner.');

  let q = supabaseAdmin.from('objectives').select('*').eq('company_id', req.company.id).order('created_at', { ascending: true }).limit(LIST_LIMIT);
  if (cycle) q = q.eq('cycle_id', cycle);
  if (level) q = q.eq('level', level);
  if (department) q = q.eq('department_id', department);
  if (ownerId) q = q.eq('owner_id', ownerId);
  if (status) q = q.eq('status', status);
  const { data: objectives, error } = await q;
  if (error) throw error;

  const [goals, profiles] = await Promise.all([withNumbers(req.company.id, objectives || []), profilesById((objectives || []).map((o) => o.owner_id))]);
  const see = await goalViewer(req, goals);
  res.json({
    success: true,
    objectives: goals.map(see).filter(Boolean).map((o) => ({ ...o, keyResults: o.keyResults.map(shown), owner: profiles[o.owner_id] || null })),
    truncated: (objectives || []).length === LIST_LIMIT,
  });
});

exports.getObjective = handler('Failed to load the goal.', async (req, res) => {
  const objective = await loadObjective(req, req.params.objectiveId);
  if (!objective) return notFound(res, 'Goal');
  const ctx = await getContext(req);
  const ownerDept = await memberDepartment(req, objective.owner_id);

  const [whole, { data: children, error }] = await Promise.all([
    standing(req.company.id, objective, { earlier: true }),
    supabaseAdmin.from('objectives').select('*').eq('parent_id', objective.id).eq('company_id', req.company.id),
  ]);
  if (error) throw error;
  // A goal somebody may not see is not there for them.
  const goal = (await goalViewer(req, [objective]))(whole);
  if (!goal) return notFound(res, 'Goal');
  let parent = null;
  if (objective.parent_id) {
    const [found, names] = await Promise.all([findInCompany('objectives', objective.parent_id, req.company.id, 'id, title, level, status'), goalNames(req, [objective.parent_id])]);
    if (found && !names[found.id]?.hidden) parent = found;
  }

  const canManage = canManageObjective(ctx, objective, ownerDept);
  // What each person added is for whoever runs the goal. Everyone else sees their own part.
  const sharesFor = (k) => (canManage || objective.owner_id === req.user.id ? k.shares : k.shares.filter((x) => x.user_id === req.user.id));
  const [work, supporters, profiles, lastByKr] = await Promise.all([
    workBehind(req, objective.id),
    withNumbers(req.company.id, children).then(async (all) => { const see = await goalViewer(req, all); return all.map(see).filter(Boolean); }),
    profilesById([objective.owner_id, ...goal.keyResults.flatMap((k) => [k.owner_id, ...sharesFor(k).map((x) => x.user_id)]), ...children.map((c) => c.owner_id)]),
    lastCheckins(goal.keyResults.filter((k) => k.source === 'CHECKIN').map((k) => k.id)),
  ]);
  res.json({
    success: true,
    objective: {
      ...goal,
      owner: profiles[objective.owner_id] || null,
      parent,
      children: supporters.map((c) => ({ id: c.id, title: c.title, level: c.level, status: c.status, owner_id: c.owner_id, progress: c.progress, owner: profiles[c.owner_id] || null })),
      keyResults: goal.keyResults.map((k) => ({
        ...shown(k), owner: profiles[k.owner_id] || null, last_checkin_at: lastByKr[k.id] ?? null,
        shares: sharesFor(k).map((x) => ({ ...x, person: profiles[x.user_id] || null })), split: k.mine_only ? 0 : k.shares.length,
        canCheckin: k.source === 'CHECKIN' && canCheckin(ctx, k, objective, ownerDept),
        canAdd: k.source === 'ENTRIES' && canAdd(ctx, k, objective, ownerDept, k.shares),
      })),
      work,
      permissions: { canManage },
    },
  });
});

/** Checks the split of a number: the people must work here. Returns { value } or { error }. */
async function readShares(req, sent, source) {
  if (sent === undefined || sent === null) return { value: [] };
  const v = validateShares(sent);
  if (v.error) return v;
  if (v.value.length && !SPLIT_SOURCES.includes(source)) return { error: 'Only amounts and finished tasks can be split between people.' };
  if (v.value.length && (!v.value.every((x) => isUuid(x.user_id)) || !(await areActiveMembers(req.company.id, v.value.map((x) => x.user_id))))) return { error: 'Everyone in the split must be an active member of this workspace.' };
  return v;
}

/**
 * Makes a goal from what a form sent, with the number that measures it (`measure`) and its split (`shares`) when they
 * are there. All of it or nothing. Returns { goal } or { error, code }.
 */
async function makeGoal(req, body, ctx) {
  const no = (error, code = 400) => ({ error, code });
  if (!LEVELS.includes(body.level)) return no(`Level must be one of: ${LEVELS.join(', ')}.`);
  const fields = validateObjectiveFields(body, { partial: false });
  if (fields.error) return no(fields.error);
  if (fields.value.status === 'ARCHIVED') return no('A new goal cannot start archived.');
  if (fields.value.health_override !== undefined) return no('Health override can be set after the goal exists.');

  // A goal has its own time. Only an app from before that names a cycle.
  let cycle = null;
  let time = {};
  if (body.cycle_id) {
    cycle = isUuid(body.cycle_id) ? await loadCycle(req, body.cycle_id) : null;
    if (!cycle) return no('Cycle not found.', 404);
  } else {
    const t = validateTime(body, clock().today);
    if (t.error) return no(t.error);
    time = t.value;
  }

  let departmentId = null;
  if (body.level === 'DEPARTMENT') {
    if (!(await departmentInCompany(req.company.id, body.department_id))) return no('A department from this workspace is required.');
    departmentId = body.department_id;
  } else if (body.level === 'COMPANY') {
    if (body.department_id) return no('A company goal has no department.');
  } else if (body.department_id) {
    if (!(await departmentInCompany(req.company.id, body.department_id))) return no('Department not found in this workspace.');
    departmentId = body.department_id;
  }

  const ownerId = body.owner_id === undefined ? req.user.id : body.owner_id;
  if (!isUuid(ownerId) || !(await areActiveMembers(req.company.id, [ownerId]))) return no('The owner must be an active member of this workspace.');

  let parentId = null;
  if (body.parent_id) {
    if (!isUuid(body.parent_id) || !(await loadObjective(req, body.parent_id))) return no('Parent goal not found.', 404);
    parentId = body.parent_id;
  }

  const candidate = { level: body.level, department_id: departmentId, owner_id: ownerId };
  if (!canManageObjective(ctx, candidate, await memberDepartment(req, ownerId))) return no('You do not have permission to create this goal.', 403);
  const block = mutationBlock(ctx, cycle, null);
  if (block) return no(block, 403);

  let measure = null;
  let shares = { value: [] };
  if (body.measure) {
    if (!KR_TYPES.includes(body.measure.type)) return no(`Type must be one of: ${KR_TYPES.join(', ')}.`);
    const v = validateKeyResultFields({ ...body.measure, title: body.measure.title || fields.value.title }, { partial: false, type: body.measure.type });
    if (v.error) return no(v.error);
    measure = { ...v.value, type: body.measure.type };
    shares = await readShares(req, body.shares, measure.source);
    if (shares.error) return no(shares.error);
  }
  // "So far this month": what was there before the goal was.
  const sofar = measure?.source === 'ENTRIES' && body.so_far ? validateEntry({ amount: body.so_far, note: 'Before this goal' }, { earliest: clock().today, today: clock().today }) : null;
  if (sofar?.error) return no(sofar.error);

  const { data: goal, error } = await supabaseAdmin.from('objectives').insert({
    company_id: req.company.id, cycle_id: cycle?.id || null, ...time, level: body.level, department_id: departmentId,
    owner_id: ownerId, parent_id: parentId, created_by: req.user.id,
    title: fields.value.title, description: fields.value.description, status: fields.value.status || 'DRAFT',
  }).select().single();
  if (error) throw error;
  if (measure) {
    try {
      const { data: keyResult, error: e1 } = await supabaseAdmin.from('key_results').insert({
        ...measure, company_id: req.company.id, objective_id: goal.id, owner_id: ownerId, created_by: req.user.id, current_value: measure.start_value,
      }).select().single();
      if (e1) throw e1;
      await saveShares(req, keyResult.id, shares.value);
      if (sofar) {
        const { error: e2 } = await supabaseAdmin.from('goal_entries').insert({ ...sofar.value, company_id: req.company.id, key_result_id: keyResult.id, user_id: null, created_by: req.user.id });
        if (e2) throw e2;
      }
    } catch (unfinished) {
      await supabaseAdmin.from('key_results').delete().eq('objective_id', goal.id).eq('company_id', req.company.id);
      await supabaseAdmin.from('objectives').delete().eq('id', goal.id).eq('company_id', req.company.id);
      throw unfinished;
    }
  }
  await logActivity(req, 'OKR_OBJECTIVE_CREATED', goal.title);
  await notify(req, ownerId, 'You have a new goal', `"${goal.title}"`, `/okrs/${goal.id}`);
  return { goal };
}

async function saveShares(req, keyResultId, shares) {
  if (!shares.length) return;
  const { error } = await supabaseAdmin.from('goal_shares').insert(shares.map((x) => ({ ...x, company_id: req.company.id, key_result_id: keyResultId })));
  if (error) throw error;
}

exports.createObjective = handler('Failed to create the goal.', async (req, res) => {
  const { goal, error, code } = await makeGoal(req, req.body || {}, await getContext(req));
  if (error) return bad(res, error, code);
  res.status(201).json({ success: true, objective: goal });
});

// GET /okrs/last-days?source=&level=&...: what the last 30 days would have given, next to the target in the form.
exports.lastDays = handler('Could not look that up.', async (req, res) => {
  const { source, level, department_id: departmentId, owner_id: ownerId, task_word: word } = req.query;
  if (!Object.hasOwn(SOURCES, source) || ['CHECKIN', 'ENTRIES', 'WORK'].includes(source) || !LEVELS.includes(level)) return bad(res, 'Nothing to look up.');
  if ((departmentId && !isUuid(departmentId)) || (ownerId && !isUuid(ownerId))) return bad(res, 'Nothing to look up.');
  const ctx = await getContext(req);
  const goal = { level, department_id: departmentId || null, owner_id: ownerId || req.user.id };
  if (!canManageObjective(ctx, goal, await memberDepartment(req, goal.owner_id))) return bad(res, 'You do not have permission to do this.', 403);
  const taskWord = typeof word === 'string' ? word.trim().slice(0, 40) : '';
  res.json({ success: true, value: await lastThirtyDays(req.company.id, { source, taskWord: taskWord || null, level, departmentId: goal.department_id, ownerId: goal.owner_id }) });
});

exports.updateObjective = handler('Failed to update the goal.', async (req, res) => {
  const objective = await loadObjective(req, req.params.objectiveId);
  if (!objective) return notFound(res, 'Goal');
  const body = req.body || {};
  const ctx = await getContext(req);
  if (!canManageObjective(ctx, objective, await memberDepartment(req, objective.owner_id))) {
    return bad(res, 'You do not have permission to change this goal.', 403);
  }
  const cycle = await loadCycle(req, objective.cycle_id);
  const keys = Object.keys(body).filter((k) => body[k] !== undefined);
  const block = mutationBlock(ctx, cycle, objective, { statusOnly: keys.length > 0 && keys.every((k) => k === 'status') });
  if (block) return bad(res, block, 403);

  const fields = validateObjectiveFields(body, { partial: true });
  if (fields.error) return bad(res, fields.error);
  const update = { ...fields.value };

  if (body.owner_id !== undefined) {
    if (!isUuid(body.owner_id) || !(await areActiveMembers(req.company.id, [body.owner_id]))) return bad(res, 'The owner must be an active member of this workspace.');
    update.owner_id = body.owner_id;
  }
  if (body.parent_id !== undefined) {
    if (body.parent_id !== null && (!isUuid(body.parent_id) || !(await loadObjective(req, body.parent_id)))) return notFound(res, 'Parent goal');
    update.parent_id = body.parent_id;
  }
  if (['repeats', 'start_date', 'end_date'].some((k) => body[k] !== undefined)) {
    // Dates of its own take a goal out of the cycle it was made in.
    const time = validateTime({ start_date: objective.start_date || cycle?.start_date, ...body }, clock().today);
    if (time.error) return bad(res, time.error);
    Object.assign(update, time.value, cycle ? { cycle_id: null } : {});
  }
  if (Object.keys(update).length === 0) return bad(res, 'Nothing to update.');

  const { data, error } = await supabaseAdmin.from('objectives').update(update).eq('id', objective.id).eq('company_id', req.company.id).select().single();
  if (error) throw error;
  await logActivity(req, 'OKR_OBJECTIVE_UPDATED', data.title);
  res.json({ success: true, objective: data });
});

exports.archiveObjective = handler('Failed to archive the goal.', async (req, res) => {
  const objective = await loadObjective(req, req.params.objectiveId);
  if (!objective) return notFound(res, 'Goal');
  const ctx = await getContext(req);
  if (!canManageObjective(ctx, objective, await memberDepartment(req, objective.owner_id))) {
    return bad(res, 'You do not have permission to archive this goal.', 403);
  }
  const block = mutationBlock(ctx, await loadCycle(req, objective.cycle_id), objective, { statusOnly: true });
  if (block) return bad(res, block, 403);
  if (objective.status === 'ARCHIVED') return bad(res, 'This goal is already archived.', 409);
  const { data, error } = await supabaseAdmin.from('objectives').update({ status: 'ARCHIVED' }).eq('id', objective.id).eq('company_id', req.company.id).select().single();
  if (error) throw error;
  await logActivity(req, 'OKR_OBJECTIVE_ARCHIVED', data.title);
  res.json({ success: true, objective: data });
});

// D13: hard delete only for an empty draft; anything with history is archived instead.
exports.deleteObjective = handler('Failed to delete the goal.', async (req, res) => {
  const objective = await loadObjective(req, req.params.objectiveId);
  if (!objective) return notFound(res, 'Goal');
  const ctx = await getContext(req);
  if (!canManageObjective(ctx, objective, await memberDepartment(req, objective.owner_id))) {
    return bad(res, 'You do not have permission to delete this goal.', 403);
  }
  const block = mutationBlock(ctx, await loadCycle(req, objective.cycle_id), null);
  if (block) return bad(res, block, 403);
  if (objective.status !== 'DRAFT') return bad(res, 'Only a draft goal can be deleted. Archive it instead.', 409);
  const [{ count: krCount, error: e1 }, { count: childCount, error: e2 }] = await Promise.all([
    supabaseAdmin.from('key_results').select('id', { count: 'exact', head: true }).eq('objective_id', objective.id),
    supabaseAdmin.from('objectives').select('id', { count: 'exact', head: true }).eq('parent_id', objective.id),
  ]);
  if (e1 || e2) throw e1 || e2;
  if (krCount > 0 || childCount > 0) return bad(res, 'This goal has numbers or goals that support it. Archive it instead.', 409);
  const { error } = await supabaseAdmin.from('objectives').delete().eq('id', objective.id).eq('company_id', req.company.id);
  if (error) throw error;
  await logActivity(req, 'OKR_OBJECTIVE_DELETED', objective.title);
  res.json({ success: true });
});

// ---------------------------------------------------------------- key results

exports.createKeyResult = handler('Failed to create the number.', async (req, res) => {
  const objective = await loadObjective(req, req.params.objectiveId);
  if (!objective) return notFound(res, 'Goal');
  const body = req.body || {};
  const ctx = await getContext(req);
  if (!canManageObjective(ctx, objective, await memberDepartment(req, objective.owner_id))) {
    return bad(res, 'You do not have permission to add numbers to this goal.', 403);
  }
  const block = mutationBlock(ctx, await loadCycle(req, objective.cycle_id), objective);
  if (block) return bad(res, block, 403);
  if (!KR_TYPES.includes(body.type)) return bad(res, `Type must be one of: ${KR_TYPES.join(', ')}.`);
  const v = validateKeyResultFields(body, { partial: false, type: body.type });
  if (v.error) return bad(res, v.error);

  const ownerId = body.owner_id === undefined ? null : body.owner_id;
  if (ownerId !== null && (!isUuid(ownerId) || !(await areActiveMembers(req.company.id, [ownerId])))) return bad(res, 'The owner must be an active member of this workspace.');

  const shares = await readShares(req, body.shares, v.value.source);
  if (shares.error) return bad(res, shares.error);
  const { data, error } = await supabaseAdmin.from('key_results').insert({
    ...v.value, company_id: req.company.id, objective_id: objective.id, type: body.type, owner_id: ownerId, created_by: req.user.id,
    current_value: v.value.start_value,
  }).select().single();
  if (error) throw error;
  await saveShares(req, data.id, shares.value);
  await logActivity(req, 'OKR_KEY_RESULT_CREATED', data.title);
  res.status(201).json({ success: true, keyResult: data });
});

exports.updateKeyResult = handler('Failed to update the number.', async (req, res) => {
  const chain = await loadKeyResultChain(req, res, req.params.keyResultId);
  if (!chain) return;
  const { keyResult, objective, cycle } = chain;
  const body = req.body || {};
  const ctx = await getContext(req);
  if (!canManageObjective(ctx, objective, await memberDepartment(req, objective.owner_id))) {
    return bad(res, 'You do not have permission to change this number.', 403);
  }
  const block = mutationBlock(ctx, cycle, objective);
  if (block) return bad(res, block, 403);
  if (body.current_value !== undefined) return bad(res, 'The current value changes only through a check-in.');
  if (['type', 'aim', 'source'].some((k) => body[k] !== undefined && body[k] !== keyResult[k])) return bad(res, 'The type of a number cannot be changed.');

  const v = validateKeyResultFields(body, { partial: true, type: keyResult.type });
  if (v.error) return bad(res, v.error);
  const update = { ...v.value };
  // The target must still differ from the start once either is edited on its own.
  const start = update.start_value ?? Number(keyResult.start_value);
  const target = update.target_value ?? Number(keyResult.target_value);
  if (keyResult.aim === 'REACH' && start === target) return bad(res, 'Target value must differ from the start value.');
  if (SPLIT_SOURCES.includes(keyResult.source) && !(target > 0 && start === 0)) return bad(res, 'The number to reach must be above 0.');
  if (keyResult.source === 'WORK' && target !== 100) return bad(res, 'All of the work has to be done.');
  if (keyResult.aim !== 'REACH' && target < 0) return bad(res, 'The number cannot be below 0.');
  // Earlier weeks or months keep what was asked of them then.
  const period = objective.repeats && target !== Number(keyResult.target_value) ? periodOf(objective, null, clock().today) : null;
  const until = period && addDays(period.start, -1);
  if (until && until >= objective.start_date && !(keyResult.past_targets || []).some((t) => t.until === until)) {
    update.past_targets = [...(keyResult.past_targets || []), { until, target: Number(keyResult.target_value) }];
  }
  if (body.owner_id !== undefined) {
    if (body.owner_id !== null && (!isUuid(body.owner_id) || !(await areActiveMembers(req.company.id, [body.owner_id])))) return bad(res, 'The owner must be an active member of this workspace.');
    update.owner_id = body.owner_id;
  }
  if (Object.keys(update).length === 0) return bad(res, 'Nothing to update.');

  const { data, error } = await supabaseAdmin.from('key_results').update(update).eq('id', keyResult.id).eq('company_id', req.company.id).select().single();
  if (error) throw error;
  await logActivity(req, 'OKR_KEY_RESULT_UPDATED', data.title);
  res.json({ success: true, keyResult: data });
});

exports.deleteKeyResult = handler('Failed to delete the number.', async (req, res) => {
  const chain = await loadKeyResultChain(req, res, req.params.keyResultId);
  if (!chain) return;
  const { keyResult, objective, cycle } = chain;
  const ctx = await getContext(req);
  if (!canManageObjective(ctx, objective, await memberDepartment(req, objective.owner_id))) {
    return bad(res, 'You do not have permission to delete this number.', 403);
  }
  const block = mutationBlock(ctx, cycle, objective);
  if (block) return bad(res, block, 403);
  const { count, error: cerr } = await supabaseAdmin.from('okr_checkins').select('id', { count: 'exact', head: true }).eq('key_result_id', keyResult.id);
  if (cerr) throw cerr;
  const { count: added, error: aerr } = await supabaseAdmin.from('goal_entries').select('id', { count: 'exact', head: true }).eq('key_result_id', keyResult.id);
  if (aerr) throw aerr;
  if (count > 0 || added > 0) return bad(res, 'This number has check-in history and cannot be deleted.', 409);
  const { error } = await supabaseAdmin.from('key_results').delete().eq('id', keyResult.id).eq('company_id', req.company.id);
  if (error) throw error;
  await logActivity(req, 'OKR_KEY_RESULT_DELETED', keyResult.title);
  res.json({ success: true });
});

// PUT /okrs/key-results/:id/shares  { shares: [{ user_id, target }] }: who adds to a number, and their part of it.
exports.setShares = handler('Could not save the split.', async (req, res) => {
  const chain = await loadKeyResultChain(req, res, req.params.keyResultId);
  if (!chain) return;
  const { keyResult, objective, cycle } = chain;
  const ctx = await getContext(req);
  if (!canManageObjective(ctx, objective, await memberDepartment(req, objective.owner_id))) return bad(res, 'You do not have permission to change this goal.', 403);
  const block = mutationBlock(ctx, cycle, objective);
  if (block) return bad(res, block, 403);
  const { value, error } = await readShares(req, req.body?.shares, keyResult.source);
  if (error) return bad(res, error);
  const { data: old, error: rerr } = await supabaseAdmin.from('goal_shares').select('id, user_id, target').eq('key_result_id', keyResult.id);
  if (rerr) throw rerr;
  // The new ones first, so that a failure in between never leaves the number without its people.
  if (value.length) {
    const { error: uerr } = await supabaseAdmin.from('goal_shares').upsert(value.map((x) => ({ ...x, company_id: req.company.id, key_result_id: keyResult.id })), { onConflict: 'key_result_id,user_id' });
    if (uerr) throw uerr;
  }
  const gone = old.filter((o) => !value.some((x) => x.user_id === o.user_id)).map((o) => o.id);
  if (gone.length) {
    const { error: derr } = await supabaseAdmin.from('goal_shares').delete().in('id', gone);
    if (derr) throw derr;
  }
  const fresh = value.filter((x) => x.user_id !== req.user.id && !old.some((o) => o.user_id === x.user_id)).map((x) => x.user_id);
  if (fresh.length) await tell(req.io, fresh, { company_id: req.company.id, title: 'You have a part in a goal', message: `"${objective.title}"`, type: 'OKR', link: `/okrs/${objective.id}` });
  await logActivity(req, 'OKR_SPLIT_CHANGED', keyResult.title);
  res.json({ success: true });
});

// ---------------------------------------------------------------- amounts

/** The first day an amount may be for: this week or month, or a few days back into the one that just ended. */
const earliestDay = (objective, cycle) => {
  const { today } = clock();
  const { start } = periodOf(objective, cycle, today);
  const back = addDays(today, -LATE_ENTRY_DAYS);
  return start < back ? start : back;
};
const loadShares = async (keyResultId) => {
  const { data, error } = await supabaseAdmin.from('goal_shares').select('user_id').eq('key_result_id', keyResultId);
  if (error) throw error;
  return data;
};

// POST /okrs/key-results/:id/entries  { amount, day, note, user_id }
exports.createEntry = handler('Could not add this.', async (req, res) => {
  const chain = await loadKeyResultChain(req, res, req.params.keyResultId);
  if (!chain) return;
  const { keyResult, objective, cycle } = chain;
  const body = req.body || {};
  if (keyResult.source !== 'ENTRIES') return bad(res, 'Nothing can be added to this number.');
  const [ctx, ownerDept, shares] = await Promise.all([getContext(req), memberDepartment(req, objective.owner_id), loadShares(keyResult.id)]);
  if (!canAdd(ctx, keyResult, objective, ownerDept, shares)) return bad(res, 'You do not have permission to add to this goal.', 403);
  const block = mutationBlock(ctx, cycle, objective);
  if (block) return bad(res, block, 403);
  const v = validateEntry(body, { earliest: earliestDay(objective, cycle), today: clock().today });
  if (v.error) return bad(res, v.error);
  const person = body.user_id || req.user.id;
  if (person !== req.user.id) {
    if (!canManageObjective(ctx, objective, ownerDept) && objective.owner_id !== req.user.id) return bad(res, 'You can only add your own.', 403);
    if (!isUuid(person) || !(await areActiveMembers(req.company.id, [person]))) return bad(res, 'That person does not work here.');
  }
  const before = await standing(req.company.id, objective);
  const { data, error } = await supabaseAdmin.from('goal_entries').insert({ ...v.value, company_id: req.company.id, key_result_id: keyResult.id, user_id: person, created_by: req.user.id }).select().single();
  if (error) throw error;
  const after = await standing(req.company.id, objective);
  await tellOwner(req, before, after);
  await logActivity(req, 'OKR_AMOUNT_ADDED', `${keyResult.title}: ${v.value.amount}`);
  const seen = (await goalViewer(req, [after]))(after);
  res.status(201).json({ success: true, entry: data, progress: seen?.keyResults.find((k) => k.id === keyResult.id)?.progress });
});

// GET /okrs/key-results/:id/entries: newest first. Whoever does not run the goal sees their own.
exports.listEntries = handler('Could not load what was added.', async (req, res) => {
  const chain = await loadKeyResultChain(req, res, req.params.keyResultId);
  if (!chain) return;
  const { keyResult, objective, cycle } = chain;
  const ctx = await getContext(req);
  const all = objective.owner_id === req.user.id || canManageObjective(ctx, objective, await memberDepartment(req, objective.owner_id));
  let q = supabaseAdmin.from('goal_entries').select('*').eq('key_result_id', keyResult.id).eq('company_id', req.company.id);
  if (!all) q = q.eq('user_id', req.user.id);
  const { data, error } = await q.order('day', { ascending: false }).order('created_at', { ascending: false }).limit(ENTRIES_SHOWN);
  if (error) throw error;
  const profiles = await profilesById(data.map((e) => e.user_id));
  const earliest = earliestDay(objective, cycle);
  res.json({ success: true, entries: data.map((e) => ({ ...e, person: profiles[e.user_id] || null, can_delete: e.day >= earliest && (all || e.created_by === req.user.id) })) });
});

// DELETE /okrs/entries/:entryId: a mistake, while its time is not over.
exports.deleteEntry = handler('Could not take this back.', async (req, res) => {
  const entry = await findInCompany('goal_entries', req.params.entryId, req.company.id);
  if (!entry) return notFound(res, 'That amount');
  const chain = await loadKeyResultChain(req, res, entry.key_result_id);
  if (!chain) return;
  const { keyResult, objective, cycle } = chain;
  const ctx = await getContext(req);
  const runs = objective.owner_id === req.user.id || canManageObjective(ctx, objective, await memberDepartment(req, objective.owner_id));
  if (!runs && entry.created_by !== req.user.id) return bad(res, 'You can only take back your own.', 403);
  const block = mutationBlock(ctx, cycle, objective);
  if (block) return bad(res, block, 403);
  if (entry.day < earliestDay(objective, cycle)) return bad(res, 'That time is over. Its numbers no longer change.', 409);
  const { error } = await supabaseAdmin.from('goal_entries').delete().eq('id', entry.id).eq('company_id', req.company.id);
  if (error) throw error;
  await logActivity(req, 'OKR_AMOUNT_REMOVED', `${keyResult.title}: ${Number(entry.amount)}`);
  res.json({ success: true });
});

// ---------------------------------------------------------------- check-ins

exports.createCheckin = handler('Failed to record the check-in.', async (req, res) => {
  const chain = await loadKeyResultChain(req, res, req.params.keyResultId);
  if (!chain) return;
  const { keyResult, objective, cycle } = chain;
  const body = req.body || {};
  const ctx = await getContext(req);
  if (!canCheckin(ctx, keyResult, objective, await memberDepartment(req, objective.owner_id))) {
    return bad(res, 'You do not have permission to check in on this number.', 403);
  }
  if (keyResult.source !== 'CHECKIN') return bad(res, 'This number fills itself.');
  const block = mutationBlock(ctx, cycle, objective);
  if (block) return bad(res, block, 403);

  const v = validateCheckinValue(body.value, keyResult.type);
  if (v.error) return bad(res, v.error);
  if (body.note !== undefined && body.note !== null && (typeof body.note !== 'string' || body.note.trim().length > 2000)) return bad(res, 'Note must be text of at most 2000 characters.');
  if (body.confidence !== undefined && body.confidence !== null && !['ON_TRACK', 'AT_RISK', 'OFF_TRACK'].includes(body.confidence)) return bad(res, 'Confidence must be ON_TRACK, AT_RISK or OFF_TRACK.');

  const before = await standing(req.company.id, objective);
  const { data, error } = await supabaseAdmin.from('okr_checkins').insert({
    company_id: req.company.id, key_result_id: keyResult.id, user_id: req.user.id, value: v.value,
    note: typeof body.note === 'string' ? (body.note.trim() || null) : null, confidence: body.confidence ?? null,
  }).select().single();
  if (error) throw error;

  const after = await standing(req.company.id, objective);
  await tellOwner(req, before, after);
  await logActivity(req, 'OKR_CHECKIN', `${keyResult.title}: ${v.value}`);
  const seen = (await goalViewer(req, [after]))(after) || after; // whoever may type a number sees it
  res.status(201).json({ success: true, checkin: data, keyResult: shown(seen.keyResults.find((k) => k.id === keyResult.id)), objectiveProgress: seen.progress });
});

exports.listCheckins = handler('Failed to load check-ins.', async (req, res) => {
  const chain = await loadKeyResultChain(req, res, req.params.keyResultId);
  if (!chain) return;
  const { keyResult, objective } = chain;
  const see = await goalViewer(req, [objective]);
  if (!see({ ...objective, keyResults: [{ ...keyResult, shares: [], progress: { progress_pct: null, health: null } }], progress: { elapsed_pct: null } })) return notFound(res, 'That number');
  const { data, error } = await supabaseAdmin.from('okr_checkins').select('*').eq('key_result_id', keyResult.id).eq('company_id', req.company.id).order('created_at', { ascending: false }).limit(200);
  if (error) throw error;
  const profiles = await profilesById((data || []).map((c) => c.user_id));
  res.json({ success: true, checkins: (data || []).map((c) => ({ ...c, author: profiles[c.user_id] || null })) });
});

// ---------------------------------------------------------------- my OKRs

exports.getMine = handler('Failed to load your OKRs.', async (req, res) => {
  const { cycle } = req.query;
  if (cycle !== undefined && !isUuid(cycle)) return bad(res, 'Invalid cycle.');

  const mine = (table, column, columns = '*') => supabaseAdmin.from(table).select(columns).eq('company_id', req.company.id).eq(column, req.user.id).limit(LIST_LIMIT);
  const results = await Promise.all([mine('objectives', 'owner_id', 'id'), mine('key_results', 'owner_id', 'id, objective_id'), mine('goal_shares', 'user_id', 'key_result_id')]);
  const failed = results.find((r) => r.error);
  if (failed) throw failed.error;
  const [owned, ownResults, parts] = results.map((r) => r.data);
  const missing = parts.map((x) => x.key_result_id).filter((id) => !ownResults.some((k) => k.id === id));
  if (missing.length) {
    const { data, error } = await supabaseAdmin.from('key_results').select('id, objective_id').in('id', missing);
    if (error) throw error;
    ownResults.push(...data);
  }
  const ids = [...new Set([...owned.map((o) => o.id), ...ownResults.map((k) => k.objective_id)])];
  if (!ids.length) return res.json({ success: true, objectives: [], keyResults: [] });
  let q = supabaseAdmin.from('objectives').select('*').eq('company_id', req.company.id).in('id', ids).neq('status', 'ARCHIVED').order('created_at', { ascending: true });
  if (cycle) q = q.eq('cycle_id', cycle);
  const { data: objectives, error } = await q;
  if (error) throw error;
  const see = await goalViewer(req, objectives);
  const goals = (await withNumbers(req.company.id, objectives)).filter((g) => cycle || !g.over).map(see).filter(Boolean);

  const keyResults = goals.flatMap((g) => g.keyResults.filter((k) => ownResults.some((o) => o.id === k.id)).map((k) => ({
    ...shown(k), share: shareOf(k, req.user.id), period: g.period, elapsed_pct: g.progress.elapsed_pct,
    objective: { id: g.id, title: g.title, level: g.level, cycle_id: g.cycle_id, status: g.status, repeats: g.repeats },
    canAdd: k.source === 'ENTRIES', canCheckin: k.source === 'CHECKIN',
  })));
  const lastByKr = await lastCheckins(keyResults.filter((k) => k.source === 'CHECKIN').map((k) => k.id));
  res.json({
    success: true,
    objectives: goals.filter((g) => g.owner_id === req.user.id).map((g) => ({ ...g, keyResults: g.keyResults.map(shown) })),
    keyResults: keyResults.map((k) => ({ ...k, last_checkin_at: lastByKr[k.id] ?? null })),
  });
});

// ---------------------------------------------------------------- ready-made start

const MAX_START = 20;
const MAX_FIELDS = 10;

/**
 * Prices, steps and details of a ready-made start: { services, columns } to save, or { error }. Nothing that is there
 * is replaced: steps only when the company has none of its own, details only with a new name.
 */
const readWork = ({ services = [], stages = null, taskFields = [], currency }, company) => {
  if (!Array.isArray(services) || services.length > MAX_SERVICES || !Array.isArray(taskFields)) return { error: 'Those choices are not valid.' };
  const priced = services.map((s) => readService(s || {}, { creating: true }));
  const wrong = priced.find((s) => s.error);
  if (wrong) return wrong;
  const columns = {};
  if (stages !== null && !company.stages) {
    const read = readStages(stages);
    if (read.error) return read;
    if (read.value) columns.stages = read.value;
  }
  const have = company.task_fields || [];
  const fresh = taskFields.filter((f) => !have.some((h) => h.name.toLowerCase() === String(f?.name).trim().toLowerCase()))
    .map((f) => (have.some((h) => h.id === f?.id) ? { ...f, id: undefined } : f));
  if (fresh.length) {
    if (have.length + fresh.length > MAX_FIELDS) return { error: `A task can have up to ${MAX_FIELDS} details of its own.` };
    const read = readFields([...have, ...fresh]);
    if (read.error) return read;
    columns.task_fields = read.value;
  }
  if (currency !== undefined && currency !== company.currency) {
    if (!CURRENCIES.includes(currency)) return { error: 'Those choices are not valid.' };
    columns.currency = currency;
  }
  return { services: priced.map((s) => s.value), columns, fields: fresh.length };
};
exports.readWork = readWork;

/** Goals, checklists, prices, steps and details somebody chose from a ready-made start, after changing what they wanted (docs/business-templates.md). */
exports.start = handler('Could not set this up. Try again.', async (req, res) => {
  const { goals = [], checklists = [] } = req.body || {};
  if (!Array.isArray(goals) || !Array.isArray(checklists) || goals.length > MAX_START || checklists.length > MAX_LISTS) return bad(res, 'Choose at least one thing to start with.');
  const work = readWork(req.body || {}, req.company);
  if (work.error) return bad(res, work.error);
  const changesWork = work.services.length + Object.keys(work.columns).length > 0;
  if (!goals.length && !checklists.length && !changesWork) return bad(res, 'Choose at least one thing to start with.');
  if (changesWork && !(can(req, 'WORK_SETUP') && can(req, 'PRICES_SEE'))) return bad(res, 'You do not have permission to set up prices and steps.', 403);
  if (checklists.length && !can(req, 'TASKS_GIVE')) return bad(res, 'You do not have permission to add checklists.', 403);
  const lists = checklists.map(readList);
  const wrong = lists.find((l) => l.error);
  if (wrong) return bad(res, wrong.error);

  const { data: existing, error } = await supabaseAdmin.from('checklists').select('name').eq('company_id', req.company.id);
  if (error) throw error;
  const { data: offered, error: serr } = await supabaseAdmin.from('services').select('id, name, active').eq('company_id', req.company.id);
  if (serr) throw serr;
  const known = new Map(offered.map((s) => [s.name.toLowerCase(), s]));
  const newServices = work.services.filter((s, i, all) => !known.has(s.name.toLowerCase()) && all.findIndex((o) => o.name.toLowerCase() === s.name.toLowerCase()) === i);
  const again = work.services.filter((s) => known.get(s.name.toLowerCase())?.active === false);
  if (offered.length + newServices.length > MAX_SERVICES) return bad(res, `The price list can have up to ${MAX_SERVICES} lines.`);
  const fresh = lists.map((l) => l.value).filter((l) => !existing.some((e) => e.name.toLowerCase() === l.name.toLowerCase()));
  if (existing.length + fresh.length > MAX_LISTS) return bad(res, `A company can have up to ${MAX_LISTS} checklists.`);

  const ctx = await getContext(req);
  const made = [];
  let problem = null;
  for (const goal of goals) {
    const { goal: saved, error: refused } = await makeGoal(req, { ...goal, status: 'ACTIVE' }, ctx);
    if (refused) { problem = `${goal?.title || 'A goal'}: ${refused}`; break; }
    made.push(saved);
  }
  if (!problem && fresh.length) {
    const { error: lerr } = await supabaseAdmin.from('checklists').insert(fresh.map((l) => ({ ...l, company_id: req.company.id, created_by: req.user.id })));
    if (lerr) throw lerr;
  }
  if (problem) {
    // All or nothing: a second try must not make the first ones twice.
    const ids = made.map((g) => g.id);
    if (ids.length) {
      const gone = [await supabaseAdmin.from('key_results').delete().in('objective_id', ids), await supabaseAdmin.from('objectives').delete().in('id', ids)].find((r) => r.error);
      if (gone) throw gone.error;
    }
    return bad(res, problem);
  }
  // Whatever fails from here is offered again on the same page, which leaves out what is there.
  if (newServices.length) {
    const { error: failedInsert } = await supabaseAdmin.from('services').insert(newServices.map((s) => ({ ...s, company_id: req.company.id, created_by: req.user.id })));
    if (failedInsert) throw failedInsert;
  }
  for (const service of again) await bringBack(req.company.id, service);
  if (Object.keys(work.columns).length) {
    const { error: failedUpdate } = await supabaseAdmin.from('companies').update(work.columns).eq('id', req.company.id);
    if (failedUpdate) throw failedUpdate;
  }
  res.status(201).json({
    success: true, goals: made.length, checklists: fresh.length, services: newServices.length + again.length, fields: work.fields, stages: Boolean(work.columns.stages),
    company: { id: req.company.id, currency: req.company.currency, stages: req.company.stages, task_fields: req.company.task_fields, ...work.columns },
  });
});
