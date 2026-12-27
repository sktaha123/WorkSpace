// An owner's own ready-made starts (docs/business-templates.md). They belong to the person, so that each of their
// companies can use them, and hold how a company works: never its people, customers, tasks or pay.
const { supabaseAdmin } = require('../config/supabase');
const { isUuid } = require('../utils/input');

const MOST = 20;
const MAX_NAME = 80;
const MAX_GOALS = 20;
const MAX_SIZE = 180000; // letters; the database refuses more than 200 kB
const FIELDS = 'id, name, content, updated_at';

const refuse = (res, code, message, more = {}) => res.status(code).json({ success: false, message, ...more });
const failed = (res, error, message) => {
  console.error('Template error:', error.message);
  refuse(res, 500, message);
};
const run = async (query) => {
  const { data, error } = await query;
  if (error) throw error;
  return data;
};
const mine = (req) => supabaseAdmin.from('setup_templates').select(FIELDS).eq('owner_id', req.user.id).order('name');

/** What of a goal can start again elsewhere: one that repeats, with its first number. */
const goalOut = ({ title, repeats, numbers }) => {
  const [first] = [...numbers].sort((a, b) => (a.created_at < b.created_at ? -1 : 1));
  if (!first || first.source === 'WORK') return null;
  const { type, source, aim, unit, task_word } = first;
  return { title, repeats, measure: { type, source, aim, target_value: Number(first.target_value), ...(unit && { unit }), ...(task_word && { task_word }) } };
};
exports.goalOut = goalOut;

/** How this company works now, without anything about anybody. */
const contentOf = async (company) => {
  const of = (table, columns) => supabaseAdmin.from(table).select(columns).eq('company_id', company.id);
  const [goals, checklists, services] = await Promise.all([
    run(of('objectives', 'title, repeats, numbers:key_results(type, source, aim, unit, task_word, target_value, created_at)').eq('level', 'COMPANY').eq('status', 'ACTIVE').not('repeats', 'is', null).order('created_at').limit(MAX_GOALS)),
    run(of('checklists', 'name, steps').order('name')),
    run(of('services', 'name, price').eq('active', true).order('name')),
  ]);
  return {
    goals: goals.map(goalOut).filter(Boolean), checklists, services: services.map((s) => ({ name: s.name, price: Number(s.price) })),
    stages: company.stages || null, taskFields: company.task_fields || [], currency: company.currency || '₹',
  };
};

// GET /templates
exports.getTemplates = async (req, res) => {
  try {
    res.status(200).json({ success: true, templates: await run(mine(req)) });
  } catch (error) { failed(res, error, 'Your templates did not load.'); }
};

// POST /templates   { name, replace }. Saves how this company works now.
exports.saveTemplate = async (req, res) => {
  try {
    const name = typeof req.body.name === 'string' ? req.body.name.trim().replace(/\s+/g, ' ') : '';
    if (!name) return refuse(res, 400, 'Give the template a name.');
    if (name.length > MAX_NAME) return refuse(res, 400, `Use up to ${MAX_NAME} letters for the name.`);
    const there = await run(mine(req));
    const old = there.find((t) => t.name.toLowerCase() === name.toLowerCase());
    if (old && req.body.replace !== true) return refuse(res, 409, `You have a template called ${old.name}.`, { code: 'EXISTS' });
    if (!old && there.length >= MOST) return refuse(res, 400, `You can keep up to ${MOST} templates.`);
    const content = await contentOf(req.company);
    if (!content.goals.length && !content.checklists.length && !content.services.length && !content.stages && !content.taskFields.length) {
      return refuse(res, 400, 'There is nothing to save yet. Add goals that repeat, checklists, prices, steps or details first.');
    }
    if (JSON.stringify(content).length > MAX_SIZE) return refuse(res, 400, 'This is too much for one template.');
    const template = await run(old
      ? supabaseAdmin.from('setup_templates').update({ name, content }).eq('id', old.id).eq('owner_id', req.user.id).select(FIELDS).single()
      : supabaseAdmin.from('setup_templates').insert({ owner_id: req.user.id, name, content }).select(FIELDS).single());
    res.status(201).json({ success: true, template });
  } catch (error) { failed(res, error, 'Could not save the template.'); }
};

// DELETE /templates/:templateId   Companies that started with it keep what they have.
exports.deleteTemplate = async (req, res) => {
  try {
    const gone = isUuid(req.params.templateId) ? await run(supabaseAdmin.from('setup_templates').delete().eq('id', req.params.templateId).eq('owner_id', req.user.id).select('id')) : [];
    if (!gone.length) return refuse(res, 404, 'This template is no longer there.');
    res.status(200).json({ success: true });
  } catch (error) { failed(res, error, 'Could not delete the template.'); }
};
