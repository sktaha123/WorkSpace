// What employees think needs doing (docs/suggest-a-task.md).
const { supabaseAdmin } = require('../config/supabase');
const { isUuid } = require('./input');
const { isManager } = require('./roles');
const { manages } = require('./departments');
const { tell } = require('./notify');

const read = async (query) => {
  const { data, error } = await query;
  if (error) throw error;
  return data;
};

/** Company managers decide about everyone's, a department manager about their people's. Nobody about their own. */
const mayDecide = (req, suggestion) => suggestion.created_by !== req.user.id
  && (isManager(req) || manages(req, suggestion.created_by));

/**
 * Decides an open suggestion, once: { suggestion }, or { code, message } when that cannot be done. Two people who
 * decide at the same moment do not both succeed.
 */
const decide = async (req, id, status, answer = null) => {
  const suggestion = isUuid(id) && await read(supabaseAdmin.from('task_suggestions').select('*')
    .eq('id', id).eq('company_id', req.company.id).maybeSingle());
  if (!suggestion || !mayDecide(req, suggestion)) return { code: 404, message: 'This suggestion is no longer here.' };
  const rows = await read(supabaseAdmin.from('task_suggestions')
    .update({ status, answer, decided_by: req.user.id, decided_at: new Date().toISOString() })
    .eq('id', id).eq('status', 'PENDING').select('id'));
  return rows.length ? { suggestion } : { code: 409, message: 'Someone has already decided about this suggestion.' };
};

/** The task could not be made: the suggestion waits again. */
const reopen = async (suggestion) => {
  const { error } = await supabaseAdmin.from('task_suggestions')
    .update({ status: 'PENDING', decided_by: null, decided_at: null }).eq('id', suggestion.id).eq('status', 'ACCEPTED');
  if (error) console.error('Reopen suggestion:', error.message);
};

/** After an accepted suggestion became a task: its photo is the Before photo, and whoever had the idea hears it. */
const becameTask = async (req, suggestion, task) => {
  try {
    if (suggestion.photo) {
      await read(supabaseAdmin.from('task_photos').insert({
        ...suggestion.photo, company_id: req.company.id, task_id: task.id, kind: 'BEFORE', taken_by: suggestion.created_by,
      }));
    }
    // The file belongs to the task now, and goes when the task goes.
    await read(supabaseAdmin.from('task_suggestions').update({ task_id: task.id, photo: null }).eq('id', suggestion.id));
  } catch (error) {
    console.error('Suggestion to task:', error.message); // the task is there; only its link or photo is missing
  }
  // Whoever gets the task is told about it already.
  if (suggestion.created_by !== task.assigned_to) {
    await tell(req.io, [suggestion.created_by], {
      company_id: req.company.id, title: 'Your suggestion was accepted', message: `${req.user.name || 'A manager'} made your suggestion '${task.title}' a task.`, type: 'SUGGESTION_ACCEPTED', link: '/dashboard',
    }, { actor_id: req.user.id });
  }
};

module.exports = { decide, reopen, becameTask };
