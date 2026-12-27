// OKR API (Phase 3, stage P3-3). Structure and integrity live in the database (migrations 13 and 14);
// who-may-do-what lives in utils/okr.js; this file wires requests to both.
const { supabaseAdmin } = require('../config/supabase');
const { actorRole, can } = require('../utils/roles');
const { isUuid } = require('../utils/input');
const { tell } = require('../utils/notify');
const { findInCompany, areActiveMembers, departmentInCompany } = require('../utils/access');
const { workBehind } = require('../utils/goals');
const {
  LEVELS, OBJECTIVE_STATUSES, KR_TYPES,
  canManageObjective, canCheckin, mutationBlock,
  validateCycle, validateObjectiveFields, validateKeyResultFields, validateCheckinValue,
} = require('../utils/okr');

const LIST_LIMIT = 500;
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

/** The role utils/okr.js goes by. Whoever has GOALS_COMPANY counts as an Admin there, and an Admin without it as a Manager. */
const goalRole = (req) => {
  const role = actorRole(req);
  if (role === 'OWNER' || role === 'EMPLOYEE') return role;
  return can(req, 'GOALS_COMPANY') ? 'ADMIN' : 'MANAGER';
};

/** Who the caller is for permission checks: role plus the departments they manage. */
async function getContext(req) {
  const role = goalRole(req);
  const managed = new Set();
  const { data: depts, error } = await supabaseAdmin.from('departments').select('id').eq('company_id', req.company.id).eq('manager_id', req.user.id);
  if (error) throw error;
  (depts || []).forEach((d) => managed.add(d.id));
  if (role === 'MANAGER' && req.membership?.department_id) managed.add(req.membership.department_id);
  return { role, userId: req.user.id, managedDepartmentIds: managed };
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
const loadCycle = (req, id) => findInCompany('okr_cycles', id, req.company.id);

/** Loads key result + objective + cycle for a key-result route, or sends 404. */
async function loadKeyResultChain(req, res, id) {
  const keyResult = await findInCompany('key_results', id, req.company.id);
  if (!keyResult) { notFound(res, 'Key result'); return null; }
  const objective = await loadObjective(req, keyResult.objective_id);
  const cycle = objective ? await loadCycle(req, objective.cycle_id) : null;
  if (!objective || !cycle) { notFound(res, 'Key result'); return null; }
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

// ---------------------------------------------------------------- objectives

async function progressFor(companyId, cycleId) {
  let q = supabaseAdmin.from('objective_progress').select('*').eq('company_id', companyId);
  if (cycleId) q = q.eq('cycle_id', cycleId);
  const { data, error } = await q;
  if (error) throw error;
  return Object.fromEntries((data || []).map((p) => [p.objective_id, p]));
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

async function objectiveProgressOne(companyId, objectiveId) {
  const { data, error } = await supabaseAdmin.from('objective_progress').select('*').eq('company_id', companyId).eq('objective_id', objectiveId).maybeSingle();
  if (error) throw error;
  return data;
}

exports.listObjectives = handler('Failed to load objectives.', async (req, res) => {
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

  const [progress, profiles] = await Promise.all([progressFor(req.company.id, cycle), profilesById((objectives || []).map((o) => o.owner_id))]);
  res.json({
    success: true,
    objectives: (objectives || []).map((o) => ({ ...o, progress: progress[o.id] || null, owner: profiles[o.owner_id] || null })),
    truncated: (objectives || []).length === LIST_LIMIT,
  });
});

exports.getObjective = handler('Failed to load the objective.', async (req, res) => {
  const objective = await loadObjective(req, req.params.objectiveId);
  if (!objective) return notFound(res, 'Objective');
  const ctx = await getContext(req);
  const ownerDept = await memberDepartment(req, objective.owner_id);

  const [{ data: krs, error: kerr }, { data: kprog, error: perr }, { data: children, error: cerr }, progress] = await Promise.all([
    supabaseAdmin.from('key_results').select('*').eq('objective_id', objective.id).eq('company_id', req.company.id).order('created_at', { ascending: true }),
    supabaseAdmin.from('key_result_progress').select('key_result_id, achieved_pct, progress_pct').eq('objective_id', objective.id).eq('company_id', req.company.id),
    supabaseAdmin.from('objectives').select('id, title, level, status, owner_id').eq('parent_id', objective.id).eq('company_id', req.company.id),
    progressFor(req.company.id, objective.cycle_id),
  ]);
  if (kerr || perr || cerr) throw kerr || perr || cerr;
  let parent = null;
  if (objective.parent_id) parent = await findInCompany('objectives', objective.parent_id, req.company.id, 'id, title, level, status');

  const byKr = Object.fromEntries((kprog || []).map((p) => [p.key_result_id, p]));
  const [work, profiles, lastByKr] = await Promise.all([
    workBehind(req, objective.id),
    profilesById([objective.owner_id, ...(krs || []).map((k) => k.owner_id), ...(children || []).map((c) => c.owner_id)]),
    lastCheckins((krs || []).map((k) => k.id)),
  ]);
  res.json({
    success: true,
    objective: {
      ...objective,
      progress: progress[objective.id] || null,
      owner: profiles[objective.owner_id] || null,
      parent,
      children: (children || []).map((c) => ({ ...c, progress: progress[c.id] || null, owner: profiles[c.owner_id] || null })),
      keyResults: (krs || []).map((k) => ({ ...k, progress: byKr[k.id] || null, owner: profiles[k.owner_id] || null, last_checkin_at: lastByKr[k.id] ?? null, canCheckin: canCheckin(ctx, k, objective, ownerDept) })),
      work,
      permissions: { canManage: canManageObjective(ctx, objective, ownerDept) },
    },
  });
});

exports.createObjective = handler('Failed to create the objective.', async (req, res) => {
  const body = req.body || {};
  if (!LEVELS.includes(body.level)) return bad(res, `Level must be one of: ${LEVELS.join(', ')}.`);
  if (!isUuid(body.cycle_id)) return bad(res, 'A cycle is required.');
  const fields = validateObjectiveFields(body, { partial: false });
  if (fields.error) return bad(res, fields.error);
  if (fields.value.status === 'ARCHIVED') return bad(res, 'A new objective cannot start archived.');
  if (fields.value.health_override !== undefined) return bad(res, 'Health override can be set after the objective exists.');

  const cycle = await loadCycle(req, body.cycle_id);
  if (!cycle) return notFound(res, 'Cycle');

  let departmentId = null;
  if (body.level === 'DEPARTMENT') {
    if (!(await departmentInCompany(req.company.id, body.department_id))) return bad(res, 'A department from this workspace is required.');
    departmentId = body.department_id;
  } else if (body.level === 'COMPANY') {
    if (body.department_id) return bad(res, 'A company objective has no department.');
  } else if (body.department_id) {
    if (!(await departmentInCompany(req.company.id, body.department_id))) return bad(res, 'Department not found in this workspace.');
    departmentId = body.department_id;
  }

  const ownerId = body.owner_id === undefined ? req.user.id : body.owner_id;
  if (!isUuid(ownerId) || !(await areActiveMembers(req.company.id, [ownerId]))) return bad(res, 'The owner must be an active member of this workspace.');

  let parentId = null;
  if (body.parent_id) {
    if (!isUuid(body.parent_id) || !(await loadObjective(req, body.parent_id))) return notFound(res, 'Parent objective');
    parentId = body.parent_id;
  }

  const candidate = { level: body.level, department_id: departmentId, owner_id: ownerId };
  const ctx = await getContext(req);
  if (!canManageObjective(ctx, candidate, await memberDepartment(req, ownerId))) {
    return bad(res, 'You do not have permission to create this objective.', 403);
  }
  const block = mutationBlock(ctx, cycle, null);
  if (block) return bad(res, block, 403);

  const { data, error } = await supabaseAdmin.from('objectives').insert({
    company_id: req.company.id, cycle_id: cycle.id, level: body.level, department_id: departmentId,
    owner_id: ownerId, parent_id: parentId, created_by: req.user.id,
    title: fields.value.title, description: fields.value.description, status: fields.value.status || 'DRAFT',
  }).select().single();
  if (error) throw error;
  await logActivity(req, 'OKR_OBJECTIVE_CREATED', data.title);
  res.status(201).json({ success: true, objective: data });
});

exports.updateObjective = handler('Failed to update the objective.', async (req, res) => {
  const objective = await loadObjective(req, req.params.objectiveId);
  if (!objective) return notFound(res, 'Objective');
  const body = req.body || {};
  const ctx = await getContext(req);
  if (!canManageObjective(ctx, objective, await memberDepartment(req, objective.owner_id))) {
    return bad(res, 'You do not have permission to change this objective.', 403);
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
    if (body.parent_id !== null && (!isUuid(body.parent_id) || !(await loadObjective(req, body.parent_id)))) return notFound(res, 'Parent objective');
    update.parent_id = body.parent_id;
  }
  if (Object.keys(update).length === 0) return bad(res, 'Nothing to update.');

  const { data, error } = await supabaseAdmin.from('objectives').update(update).eq('id', objective.id).eq('company_id', req.company.id).select().single();
  if (error) throw error;
  await logActivity(req, 'OKR_OBJECTIVE_UPDATED', data.title);
  res.json({ success: true, objective: data });
});

exports.archiveObjective = handler('Failed to archive the objective.', async (req, res) => {
  const objective = await loadObjective(req, req.params.objectiveId);
  if (!objective) return notFound(res, 'Objective');
  const ctx = await getContext(req);
  if (!canManageObjective(ctx, objective, await memberDepartment(req, objective.owner_id))) {
    return bad(res, 'You do not have permission to archive this objective.', 403);
  }
  const block = mutationBlock(ctx, await loadCycle(req, objective.cycle_id), objective, { statusOnly: true });
  if (block) return bad(res, block, 403);
  if (objective.status === 'ARCHIVED') return bad(res, 'This objective is already archived.', 409);
  const { data, error } = await supabaseAdmin.from('objectives').update({ status: 'ARCHIVED' }).eq('id', objective.id).eq('company_id', req.company.id).select().single();
  if (error) throw error;
  await logActivity(req, 'OKR_OBJECTIVE_ARCHIVED', data.title);
  res.json({ success: true, objective: data });
});

// D13: hard delete only for an empty draft; anything with history is archived instead.
exports.deleteObjective = handler('Failed to delete the objective.', async (req, res) => {
  const objective = await loadObjective(req, req.params.objectiveId);
  if (!objective) return notFound(res, 'Objective');
  const ctx = await getContext(req);
  if (!canManageObjective(ctx, objective, await memberDepartment(req, objective.owner_id))) {
    return bad(res, 'You do not have permission to delete this objective.', 403);
  }
  const block = mutationBlock(ctx, await loadCycle(req, objective.cycle_id), null);
  if (block) return bad(res, block, 403);
  if (objective.status !== 'DRAFT') return bad(res, 'Only a draft objective can be deleted. Archive it instead.', 409);
  const [{ count: krCount, error: e1 }, { count: childCount, error: e2 }] = await Promise.all([
    supabaseAdmin.from('key_results').select('id', { count: 'exact', head: true }).eq('objective_id', objective.id),
    supabaseAdmin.from('objectives').select('id', { count: 'exact', head: true }).eq('parent_id', objective.id),
  ]);
  if (e1 || e2) throw e1 || e2;
  if (krCount > 0 || childCount > 0) return bad(res, 'This objective has key results or child objectives. Archive it instead.', 409);
  const { error } = await supabaseAdmin.from('objectives').delete().eq('id', objective.id).eq('company_id', req.company.id);
  if (error) throw error;
  await logActivity(req, 'OKR_OBJECTIVE_DELETED', objective.title);
  res.json({ success: true });
});

// ---------------------------------------------------------------- key results

exports.createKeyResult = handler('Failed to create the key result.', async (req, res) => {
  const objective = await loadObjective(req, req.params.objectiveId);
  if (!objective) return notFound(res, 'Objective');
  const body = req.body || {};
  const ctx = await getContext(req);
  if (!canManageObjective(ctx, objective, await memberDepartment(req, objective.owner_id))) {
    return bad(res, 'You do not have permission to add key results to this objective.', 403);
  }
  const block = mutationBlock(ctx, await loadCycle(req, objective.cycle_id), objective);
  if (block) return bad(res, block, 403);
  if (!KR_TYPES.includes(body.type)) return bad(res, `Type must be one of: ${KR_TYPES.join(', ')}.`);
  const v = validateKeyResultFields(body, { partial: false, type: body.type });
  if (v.error) return bad(res, v.error);

  const ownerId = body.owner_id === undefined ? null : body.owner_id;
  if (ownerId !== null && (!isUuid(ownerId) || !(await areActiveMembers(req.company.id, [ownerId])))) return bad(res, 'The owner must be an active member of this workspace.');

  const { data, error } = await supabaseAdmin.from('key_results').insert({
    ...v.value, company_id: req.company.id, objective_id: objective.id, type: body.type, owner_id: ownerId, created_by: req.user.id,
    current_value: v.value.start_value,
  }).select().single();
  if (error) throw error;
  await logActivity(req, 'OKR_KEY_RESULT_CREATED', data.title);
  res.status(201).json({ success: true, keyResult: data });
});

exports.updateKeyResult = handler('Failed to update the key result.', async (req, res) => {
  const chain = await loadKeyResultChain(req, res, req.params.keyResultId);
  if (!chain) return;
  const { keyResult, objective, cycle } = chain;
  const body = req.body || {};
  const ctx = await getContext(req);
  if (!canManageObjective(ctx, objective, await memberDepartment(req, objective.owner_id))) {
    return bad(res, 'You do not have permission to change this key result.', 403);
  }
  const block = mutationBlock(ctx, cycle, objective);
  if (block) return bad(res, block, 403);
  if (body.current_value !== undefined) return bad(res, 'The current value changes only through a check-in.');
  if (body.type !== undefined && body.type !== keyResult.type) return bad(res, 'The type of a key result cannot be changed.');

  const v = validateKeyResultFields(body, { partial: true, type: keyResult.type });
  if (v.error) return bad(res, v.error);
  const update = { ...v.value };
  // The target must still differ from the start once either is edited on its own.
  const start = update.start_value ?? Number(keyResult.start_value);
  const target = update.target_value ?? Number(keyResult.target_value);
  if (start === target) return bad(res, 'Target value must differ from the start value.');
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

exports.deleteKeyResult = handler('Failed to delete the key result.', async (req, res) => {
  const chain = await loadKeyResultChain(req, res, req.params.keyResultId);
  if (!chain) return;
  const { keyResult, objective, cycle } = chain;
  const ctx = await getContext(req);
  if (!canManageObjective(ctx, objective, await memberDepartment(req, objective.owner_id))) {
    return bad(res, 'You do not have permission to delete this key result.', 403);
  }
  const block = mutationBlock(ctx, cycle, objective);
  if (block) return bad(res, block, 403);
  const { count, error: cerr } = await supabaseAdmin.from('okr_checkins').select('id', { count: 'exact', head: true }).eq('key_result_id', keyResult.id);
  if (cerr) throw cerr;
  if (count > 0) return bad(res, 'This key result has check-in history and cannot be deleted.', 409);
  const { error } = await supabaseAdmin.from('key_results').delete().eq('id', keyResult.id).eq('company_id', req.company.id);
  if (error) throw error;
  await logActivity(req, 'OKR_KEY_RESULT_DELETED', keyResult.title);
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
    return bad(res, 'You do not have permission to check in on this key result.', 403);
  }
  const block = mutationBlock(ctx, cycle, objective);
  if (block) return bad(res, block, 403);

  const v = validateCheckinValue(body.value, keyResult.type);
  if (v.error) return bad(res, v.error);
  if (body.note !== undefined && body.note !== null && (typeof body.note !== 'string' || body.note.trim().length > 2000)) return bad(res, 'Note must be text of at most 2000 characters.');
  if (body.confidence !== undefined && body.confidence !== null && !['ON_TRACK', 'AT_RISK', 'OFF_TRACK'].includes(body.confidence)) return bad(res, 'Confidence must be ON_TRACK, AT_RISK or OFF_TRACK.');

  const before = await objectiveProgressOne(req.company.id, objective.id);
  const { data, error } = await supabaseAdmin.from('okr_checkins').insert({
    company_id: req.company.id, key_result_id: keyResult.id, user_id: req.user.id, value: v.value,
    note: typeof body.note === 'string' ? (body.note.trim() || null) : null, confidence: body.confidence ?? null,
  }).select().single();
  if (error) throw error;

  const { data: kr } = await supabaseAdmin.from('key_results').select('*').eq('id', keyResult.id).single();
  const { data: krProgress } = await supabaseAdmin.from('key_result_progress').select('achieved_pct, progress_pct').eq('key_result_id', keyResult.id).single();
  const after = await objectiveProgressOne(req.company.id, objective.id);

  // D15: tell the objective's owner when it slips into AT_RISK or OFF_TRACK.
  if (after && ['AT_RISK', 'OFF_TRACK'].includes(after.health) && before?.health !== after.health) {
    await notify(req, objective.owner_id, 'Goal needs attention',
      `"${objective.title}" is now ${after.health === 'AT_RISK' ? 'at risk' : 'off track'} (${Math.round(after.progress_pct)}% done, ${Math.round(after.elapsed_pct)}% of the time gone).`,
      `/okrs/${objective.id}`);
  }
  await logActivity(req, 'OKR_CHECKIN', `${keyResult.title}: ${v.value}`);
  res.status(201).json({ success: true, checkin: data, keyResult: { ...kr, progress: krProgress || null }, objectiveProgress: after || null });
});

exports.listCheckins = handler('Failed to load check-ins.', async (req, res) => {
  const keyResult = await findInCompany('key_results', req.params.keyResultId, req.company.id, 'id');
  if (!keyResult) return notFound(res, 'Key result');
  const { data, error } = await supabaseAdmin.from('okr_checkins').select('*').eq('key_result_id', keyResult.id).eq('company_id', req.company.id).order('created_at', { ascending: false }).limit(200);
  if (error) throw error;
  const profiles = await profilesById((data || []).map((c) => c.user_id));
  res.json({ success: true, checkins: (data || []).map((c) => ({ ...c, author: profiles[c.user_id] || null })) });
});

// ---------------------------------------------------------------- my OKRs

exports.getMine = handler('Failed to load your OKRs.', async (req, res) => {
  const { cycle } = req.query;
  if (cycle !== undefined && !isUuid(cycle)) return bad(res, 'Invalid cycle.');

  let cycleIds;
  if (cycle) cycleIds = [cycle];
  else {
    const { data: active, error } = await supabaseAdmin.from('okr_cycles').select('id').eq('company_id', req.company.id).eq('status', 'ACTIVE');
    if (error) throw error;
    cycleIds = (active || []).map((c) => c.id);
  }
  if (cycleIds.length === 0) return res.json({ success: true, objectives: [], keyResults: [] });

  const { data: objectives, error: oerr } = await supabaseAdmin.from('objectives').select('*').eq('company_id', req.company.id).eq('owner_id', req.user.id).in('cycle_id', cycleIds).neq('status', 'ARCHIVED').order('created_at', { ascending: true }).limit(LIST_LIMIT);
  if (oerr) throw oerr;
  const { data: owned, error: kerr } = await supabaseAdmin.from('key_results').select('*, objectives!inner(id, title, level, cycle_id, status)').eq('company_id', req.company.id).eq('owner_id', req.user.id).in('objectives.cycle_id', cycleIds).neq('objectives.status', 'ARCHIVED').limit(LIST_LIMIT);
  if (kerr) throw kerr;
  const { data: kprog, error: perr } = await supabaseAdmin.from('key_result_progress').select('key_result_id, achieved_pct, progress_pct').eq('company_id', req.company.id);
  if (perr) throw perr;
  const byKr = Object.fromEntries((kprog || []).map((p) => [p.key_result_id, p]));
  const [progress, lastByKr] = await Promise.all([
    progressFor(req.company.id, cycle || null),
    lastCheckins((owned || []).map((k) => k.id)),
  ]);

  res.json({
    success: true,
    objectives: (objectives || []).map((o) => ({ ...o, progress: progress[o.id] || null })),
    keyResults: (owned || []).map(({ objectives: obj, ...k }) => ({ ...k, objective: obj, progress: byKr[k.id] || null, last_checkin_at: lastByKr[k.id] ?? null })),
  });
});
