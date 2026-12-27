// Checklists: steps written once and put on many tasks (docs/checklists.md). For whoever may give out tasks.
const { supabaseAdmin } = require('../config/supabase');
const { isUuid } = require('../utils/input');
const { can } = require('../utils/permissions');
const { readSteps } = require('../utils/steps');

const MAX_NAME = 80;
const MAX_LISTS = 100;
const FIELDS = 'id, name, steps, created_by';

const refuse = (res, code, message) => res.status(code).json({ success: false, message });
const failed = (res, error, message) => {
  console.error('Checklist error:', error.message);
  refuse(res, 500, message);
};
const run = async (query) => {
  const { data, error } = await query;
  if (error) throw error;
  return data;
};

const readList = (body) => {
  const name = typeof body.name === 'string' ? body.name.trim() : '';
  if (!name) return { error: 'Give the checklist a name.' };
  if (name.length > MAX_NAME) return { error: `The name can have up to ${MAX_NAME} letters.` };
  const steps = readSteps(body.steps);
  if (steps.error) return steps;
  if (!steps.value.length) return { error: 'Write at least one step.' };
  return { value: { name, steps: steps.value } };
};

exports.readList = readList;
exports.MAX_LISTS = MAX_LISTS;

/** A department manager uses every list, but changes only the ones they made. */
const own = (req, query) => (can(req, 'TASKS_GIVE') ? query : query.eq('created_by', req.user.id));

// GET /tasks/checklists
exports.getChecklists = async (req, res) => {
  try {
    const checklists = await run(supabaseAdmin.from('checklists').select(FIELDS).eq('company_id', req.company.id).order('name'));
    res.status(200).json({ success: true, checklists: checklists.map((c) => ({ ...c, can_change: can(req, 'TASKS_GIVE') || c.created_by === req.user.id })) });
  } catch (error) { failed(res, error, 'The checklists did not load.'); }
};

// POST /tasks/checklists   { name, steps }
exports.createChecklist = async (req, res) => {
  try {
    const { value, error } = readList(req.body);
    if (error) return refuse(res, 400, error);
    const all = await run(supabaseAdmin.from('checklists').select('id').eq('company_id', req.company.id));
    if (all.length >= MAX_LISTS) return refuse(res, 400, `A company can have up to ${MAX_LISTS} checklists.`);
    const [checklist] = await run(supabaseAdmin.from('checklists').insert({ ...value, company_id: req.company.id, created_by: req.user.id }).select(FIELDS));
    res.status(201).json({ success: true, checklist });
  } catch (error) { failed(res, error, 'Could not save the checklist.'); }
};

// PUT /tasks/checklists/:checklistId   { name, steps }. Tasks that already have it keep their own copy.
exports.updateChecklist = async (req, res) => {
  try {
    const { checklistId } = req.params;
    const { value, error } = readList(req.body);
    if (error) return refuse(res, 400, error);
    const [checklist] = isUuid(checklistId) ? await run(own(req, supabaseAdmin.from('checklists')
      .update({ ...value, updated_at: new Date().toISOString() }).eq('id', checklistId).eq('company_id', req.company.id)).select(FIELDS)) : [];
    if (!checklist) return refuse(res, 404, 'You cannot change this checklist.');
    res.status(200).json({ success: true, checklist });
  } catch (error) { failed(res, error, 'Could not save the checklist.'); }
};

// DELETE /tasks/checklists/:checklistId
exports.deleteChecklist = async (req, res) => {
  try {
    const { checklistId } = req.params;
    const gone = isUuid(checklistId) ? await run(own(req, supabaseAdmin.from('checklists')
      .delete().eq('id', checklistId).eq('company_id', req.company.id)).select('id')) : [];
    if (!gone.length) return refuse(res, 404, 'You cannot delete this checklist.');
    res.status(200).json({ success: true });
  } catch (error) { failed(res, error, 'Could not delete the checklist.'); }
};
