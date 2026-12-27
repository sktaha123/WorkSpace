// OKR rules that the database cannot enforce because it does not know the caller's role.
// Pure functions only (no I/O), so test/okr.test.js covers them without a database.
// Decisions: docs/phase-3-plan.md (D1 to D16). The database enforces structure and integrity
// (migrations 13 and 14); this file enforces who may do what, and validates request bodies.

const LEVELS = ['COMPANY', 'DEPARTMENT', 'INDIVIDUAL'];
const OBJECTIVE_STATUSES = ['DRAFT', 'ACTIVE', 'ARCHIVED'];
const HEALTH_VALUES = ['ON_TRACK', 'AT_RISK', 'OFF_TRACK'];
const KR_TYPES = ['NUMERIC', 'PERCENT', 'BINARY'];
const AIMS = ['REACH', 'AT_LEAST', 'AT_MOST'];
/** Where a number comes from (docs/goals.md), with the aims and the types that make sense for it. */
const SOURCES = {
  CHECKIN: { aims: AIMS, types: KR_TYPES },
  ENTRIES: { aims: ['REACH'], types: ['NUMERIC'] },
  TASKS_DONE: { aims: ['REACH'], types: ['NUMERIC'], word: true },
  SALES: { aims: ['REACH'], types: ['NUMERIC'], word: true },
  ON_TIME: { aims: ['AT_LEAST'], types: ['PERCENT'], word: true },
  FIRST_TIME: { aims: ['AT_LEAST'], types: ['PERCENT'], word: true },
  HAPPY: { aims: ['AT_LEAST'], types: ['PERCENT'] },
  COMPLAINTS: { aims: ['AT_MOST'], types: ['NUMERIC'] },
  WORK: { aims: ['REACH'], types: ['PERCENT'] },
};
const REPEATS = ['WEEK', 'MONTH', 'QUARTER'];
const MAX_SHARES = 200;

const MAX_VALUE = 1000000000;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

const isOwner = (role) => role === 'OWNER';
const isOwnerOrAdmin = (role) => role === 'OWNER' || role === 'ADMIN';

/**
 * ctx = { role, userId, managedDepartmentIds: Set }  role is the company role. A "department manager" is a member
 * named in departments.manager_id, or a MANAGER whose own membership is in that department.
 *
 * D11: company objectives: Owner, Admin. Department objectives: Owner, Admin, that department's
 * manager. Individual objectives: their department's manager, Owner, Admin, and the person
 * themself when they are a Manager. Employees do not create or edit goals; they check in.
 * ownerDepartmentId is the department of the objective's owner (used for INDIVIDUAL objectives).
 */
function canManageObjective(ctx, objective, ownerDepartmentId = null) {
  if (isOwnerOrAdmin(ctx.role)) return true;
  if (objective.level === 'COMPANY') return false;
  if (objective.level === 'DEPARTMENT') return Boolean(objective.department_id) && ctx.managedDepartmentIds.has(objective.department_id);
  // INDIVIDUAL
  if (ctx.role !== 'EMPLOYEE' && objective.owner_id && objective.owner_id === ctx.userId) return true;
  return Boolean(ownerDepartmentId) && ctx.managedDepartmentIds.has(ownerDepartmentId);
}

/** D12: the key result's owner, the objective's owner, and anyone who can edit the objective. */
function canCheckin(ctx, keyResult, objective, ownerDepartmentId = null) {
  return keyResult.owner_id === ctx.userId
    || objective.owner_id === ctx.userId
    || canManageObjective(ctx, objective, ownerDepartmentId);
}

/** Adding an amount: also everyone the number is split between. */
function canAdd(ctx, keyResult, objective, ownerDepartmentId = null, shares = []) {
  return shares.some((s) => s.user_id === ctx.userId) || canCheckin(ctx, keyResult, objective, ownerDepartmentId);
}

/**
 * D3: a closed cycle is read-only except for Owners. Archived objectives are read-only too
 * (to edit one, change its status back first). Returns an error message or null.
 * `statusOnly` lets a PATCH that only changes status through on an archived objective.
 */
function mutationBlock({ role }, cycle, objective, { statusOnly = false } = {}) {
  if (cycle?.status === 'CLOSED' && !isOwner(role)) return 'This cycle is closed. Only an Owner can change it.';
  if (objective?.status === 'ARCHIVED' && !statusOnly) return 'This goal is archived. Restore it before changing it.';
  return null;
}

// ---------- validation (each returns { error } or { value }) ----------

const text = (v, { min = 1, max, label }) => {
  if (typeof v !== 'string') return { error: `${label} is required.` };
  const t = v.trim();
  if (t.length < min) return { error: `${label} is required.` };
  if (t.length > max) return { error: `${label} must be at most ${max} characters.` };
  return { value: t };
};

const optionalText = (v, { max, label }) => {
  if (v === undefined || v === null || v === '') return { value: null };
  if (typeof v !== 'string') return { error: `${label} must be text.` };
  const t = v.trim();
  if (t.length > max) return { error: `${label} must be at most ${max} characters.` };
  return { value: t || null };
};

const isRealDate = (s) => {
  if (typeof s !== 'string' || !DATE_RE.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
};

const number = (v, label) => {
  if (v === '' || v === null || typeof v === 'boolean' || Array.isArray(v)) return { error: `${label} must be a number.` };
  const n = Number(v);
  if (!Number.isFinite(n)) return { error: `${label} must be a number.` };
  if (Math.abs(n) > MAX_VALUE) return { error: `${label} is too large.` };
  return { value: n };
};

function validateCycle(body, current = null) {
  const out = {};
  if (!current || body.name !== undefined) {
    const r = text(body.name, { max: 100, label: 'Cycle name' });
    if (r.error) return r;
    out.name = r.value;
  }
  for (const key of ['start_date', 'end_date']) {
    if (!current || body[key] !== undefined) {
      if (!isRealDate(body[key])) return { error: `${key === 'start_date' ? 'Start' : 'End'} date must be a real date (YYYY-MM-DD).` };
      out[key] = body[key];
    }
  }
  const start = out.start_date || current?.start_date;
  const end = out.end_date || current?.end_date;
  if (start && end && !(end > start)) return { error: 'End date must be after the start date.' };
  if (Object.keys(out).length === 0) return { error: 'Nothing to update.' };
  return { value: out };
}

/** When a goal runs: { repeats, start_date, end_date }. Either it repeats, or it has a last day. `today` starts it when no day is given. */
function validateTime(body, today) {
  const start = body.start_date || today;
  if (!isRealDate(start)) return { error: 'The first day must be a real date.' };
  if (body.repeats) {
    if (!REPEATS.includes(body.repeats)) return { error: 'A goal can repeat every week, month or quarter.' };
    return { value: { repeats: body.repeats, start_date: start, end_date: null } };
  }
  if (!isRealDate(body.end_date)) return { error: 'Choose until when, or let the goal repeat.' };
  if (body.end_date < start) return { error: 'The last day must not be before the first day.' };
  return { value: { repeats: null, start_date: start, end_date: body.end_date } };
}

/** Who adds to a number and how much of it is theirs: [{ user_id, target }]. No target means no number of their own. */
function validateShares(sent) {
  if (!Array.isArray(sent) || sent.length > MAX_SHARES) return { error: 'The split could not be read.' };
  const value = [];
  for (const row of sent) {
    if (typeof row?.user_id !== 'string' || value.some((v) => v.user_id === row.user_id)) return { error: 'Each person can be in the split once.' };
    const empty = row.target === null || row.target === undefined || row.target === '';
    const r = empty ? { value: null } : number(row.target, 'Each part');
    if (r.error) return r;
    if (!empty && !(r.value > 0)) return { error: 'Each part must be above 0.' };
    value.push({ user_id: row.user_id, target: r.value });
  }
  return { value };
}

/** An amount somebody adds. `earliest` and `today` are the days it may be for. */
function validateEntry(body, { earliest, today }) {
  const amount = number(body.amount, 'The amount');
  if (amount.error) return amount;
  if (!amount.value) return { error: 'The amount cannot be 0.' };
  const day = body.day || today;
  if (!isRealDate(day) || day > today || day < earliest) return { error: 'Choose a day in the time the goal is in now.' };
  const note = optionalText(body.note, { max: 200, label: 'Note' });
  if (note.error) return note;
  return { value: { amount: amount.value, day, note: note.value } };
}

/** Fields shared by create and update. `partial` = update (only validate what was sent). */
function validateObjectiveFields(body, { partial }) {
  const out = {};
  if (!partial || body.title !== undefined) {
    const r = text(body.title, { max: 200, label: 'Title' });
    if (r.error) return r;
    out.title = r.value;
  }
  if (!partial || body.description !== undefined) {
    const r = optionalText(body.description, { max: 2000, label: 'Description' });
    if (r.error) return r;
    out.description = r.value;
  }
  if (body.status !== undefined) {
    if (!OBJECTIVE_STATUSES.includes(body.status)) return { error: `Status must be one of: ${OBJECTIVE_STATUSES.join(', ')}.` };
    out.status = body.status;
  }
  if (body.health_override !== undefined) {
    if (body.health_override !== null && !HEALTH_VALUES.includes(body.health_override)) {
      return { error: `Health must be one of: ${HEALTH_VALUES.join(', ')}, or null to clear it.` };
    }
    out.health_override = body.health_override;
  }
  return { value: out };
}

function validateKeyResultFields(body, { partial, type }) {
  const out = {};
  if (!partial || body.title !== undefined) {
    const r = text(body.title, { max: 200, label: 'Title' });
    if (r.error) return r;
    out.title = r.value;
  }
  if (body.unit !== undefined) {
    const r = optionalText(body.unit, { max: 20, label: 'Unit' });
    if (r.error) return r;
    out.unit = r.value;
  }
  if (body.weight !== undefined) {
    const r = number(body.weight, 'Weight');
    if (r.error) return r;
    if (!(r.value > 0 && r.value <= 100)) return { error: 'Weight must be above 0 and at most 100.' };
    out.weight = r.value;
  }
  if (body.due_date !== undefined) {
    if (body.due_date !== null && !isRealDate(body.due_date)) return { error: 'Due date must be a real date (YYYY-MM-DD) or null.' };
    out.due_date = body.due_date;
  }
  const source = body.source || 'CHECKIN';
  if (!partial) {
    const rule = Object.hasOwn(SOURCES, source) ? SOURCES[source] : null;
    if (!rule) return { error: 'Choose where the number comes from.' };
    out.source = source;
    out.aim = body.aim || (rule.aims.includes('REACH') ? 'REACH' : rule.aims[0]);
    if (!rule.aims.includes(out.aim) || !rule.types.includes(type) || (type === 'BINARY' && out.aim !== 'REACH')) return { error: 'This kind of goal does not fit where the number comes from.' };
  }
  if (body.task_word !== undefined) {
    const r = optionalText(body.task_word, { max: 40, label: 'The word' });
    if (r.error) return r;
    out.task_word = partial || SOURCES[source].word ? r.value : null;
  }
  for (const key of ['start_value', 'target_value']) {
    if (body[key] !== undefined) {
      const r = number(body[key], key === 'start_value' ? 'Start value' : 'Target value');
      if (r.error) return r;
      out[key] = r.value;
    }
  }
  if (!partial) {
    // Fixed shapes for PERCENT and BINARY; NUMERIC needs an explicit target.
    if (type === 'PERCENT') { out.start_value = out.start_value ?? 0; out.target_value = out.target_value ?? 100; }
    if (type === 'BINARY') { out.start_value = 0; out.target_value = 1; }
    if (type === 'NUMERIC') {
      out.start_value = out.start_value ?? 0;
      if (out.target_value === undefined) return { error: 'Target value is required.' };
    }
  }
  if (!partial && (out.aim !== 'REACH' || source === 'WORK')) out.start_value = 0;
  if (!partial && source === 'WORK') out.target_value = 100;
  if (!partial && ['ENTRIES', 'TASKS_DONE', 'SALES'].includes(source) && !(out.target_value > out.start_value && out.start_value === 0)) return { error: 'The number to reach must be above 0.' };
  if (!partial && out.aim !== 'REACH' && out.target_value < 0) return { error: 'The number cannot be below 0.' };
  const start = out.start_value;
  const target = out.target_value;
  if ((partial || out.aim === 'REACH') && start !== undefined && target !== undefined && start === target) return { error: 'Target value must differ from the start value.' };
  if (type === 'PERCENT') {
    for (const k of ['start_value', 'target_value']) {
      if (out[k] !== undefined && (out[k] < 0 || out[k] > 100)) return { error: 'A percentage number must stay between 0 and 100.' };
    }
  }
  if (type === 'BINARY' && partial && (out.start_value !== undefined || out.target_value !== undefined)) {
    return { error: 'A done/not-done number has a fixed start of 0 and target of 1.' };
  }
  return { value: out };
}

/** A check-in value must suit the key result's type. */
function validateCheckinValue(value, type) {
  const r = number(value, 'Value');
  if (r.error) return r;
  if (type === 'PERCENT' && (r.value < 0 || r.value > 100)) return { error: 'A percentage must be between 0 and 100.' };
  if (type === 'BINARY' && r.value !== 0 && r.value !== 1) return { error: 'A done/not-done check-in must be 0 (not done) or 1 (done).' };
  return r;
}

module.exports = {
  LEVELS, OBJECTIVE_STATUSES, HEALTH_VALUES, KR_TYPES, SOURCES,
  canManageObjective, canCheckin, canAdd, mutationBlock,
  isRealDate, validateCycle, validateTime, validateShares, validateEntry, validateObjectiveFields, validateKeyResultFields, validateCheckinValue,
};
