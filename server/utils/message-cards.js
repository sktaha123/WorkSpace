// What a message shows besides its words (docs/chat-plan.md): a shared task, as it is now.
const { supabaseAdmin } = require('../config/supabase');

const TASK = 'id, title, status, deadline, assigned_to, stuck_reason';

/** The messages, each with `shared_task`: the task it shows, or null. */
const withCards = async (messages) => {
  const ids = [...new Set(messages.map((m) => m.shared_task_id).filter(Boolean))];
  if (!ids.length) return messages;
  const { data, error } = await supabaseAdmin.from('tasks').select(TASK).in('id', ids);
  if (error) throw error;
  const byId = new Map(data.map((t) => [t.id, t]));
  return messages.map((m) => (m.shared_task_id ? { ...m, shared_task: byId.get(m.shared_task_id) || null } : m));
};

module.exports = { withCards };
