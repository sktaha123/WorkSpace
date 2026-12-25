// The steps of a task (table subtasks), and the rule that all of them must be ticked (docs/checklists.md).
const { supabaseAdmin } = require('../config/supabase');

const MAX_STEPS = 30;
const MAX_STEP = 160;

/** Steps sent by a form: { value } without the empty lines, or { error }. */
const readSteps = (sent) => {
  if (sent === undefined || sent === null) return { value: [] };
  if (!Array.isArray(sent) || !sent.every((s) => typeof s === 'string')) return { error: 'Write the steps one by one.' };
  const value = sent.map((s) => s.trim()).filter(Boolean);
  if (value.length > MAX_STEPS) return { error: `A list can have up to ${MAX_STEPS} steps.` };
  if (value.some((s) => s.length > MAX_STEP)) return { error: `A step can have up to ${MAX_STEP} letters.` };
  return { value };
};

/** Adds steps to a task in this order. Rows added at once would share one time and lose it. */
const addSteps = async (task, titles, createdBy) => {
  if (!titles.length) return;
  const start = Date.now();
  const { error } = await supabaseAdmin.from('subtasks').insert(titles.map((title, i) => ({
    task_id: task.id, company_id: task.company_id, title, status: 'TODO', created_by: createdBy, created_at: new Date(start + i).toISOString(),
  })));
  if (error) throw error;
};

const inOrder = (steps) => [...(steps || [])].sort((a, b) => Date.parse(a.created_at) - Date.parse(b.created_at));

/** Why this task cannot be sent yet, or null. Only tasks whose steps must all be ticked are held back. */
const stepsLeft = async (task) => {
  if (!task.permissions?.requires_steps) return null;
  const { data, error } = await supabaseAdmin.from('subtasks').select('id').eq('task_id', task.id).neq('status', 'COMPLETED');
  if (error) throw error;
  if (!data.length) return null;
  return data.length === 1 ? 'Tick the last step first.' : `Tick the other ${data.length} steps first.`;
};

module.exports = { MAX_STEPS, MAX_STEP, readSteps, addSteps, inOrder, stepsLeft };
