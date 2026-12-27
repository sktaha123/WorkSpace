// What a message shows besides its words (docs/chat-plan.md): a shared task as it is now, or a poll with its votes.
const { supabaseAdmin } = require('../config/supabase');

const TASK = 'id, title, status, stage, deadline, assigned_to, stuck_reason';
const MAX_ROWS = 1000; // the most the database gives at once

const read = async (query) => {
  const { data, error } = await query;
  if (error) throw error;
  return data;
};

const tasksOf = async (messages) => {
  const ids = [...new Set(messages.map((m) => m.shared_task_id).filter(Boolean))];
  return new Map((ids.length ? await read(supabaseAdmin.from('tasks').select(TASK).in('id', ids)) : []).map((t) => [t.id, t]));
};

/** { messageId: [{ user_id, option }] } */
const votesOn = async (ids) => {
  const votes = Object.fromEntries(ids.map((id) => [id, []]));
  for (let from = 0; ids.length; from += MAX_ROWS) {
    const rows = await read(supabaseAdmin.from('poll_votes').select('message_id, user_id, option').in('message_id', ids)
      .order('message_id').order('user_id').range(from, from + MAX_ROWS - 1));
    rows.forEach(({ message_id: id, user_id, option }) => votes[id].push({ user_id, option }));
    if (rows.length < MAX_ROWS) break;
  }
  return votes;
};

/** The messages, each with `shared_task`, the task it shows or null, and `poll.votes`. */
const withCards = async (messages) => {
  const [tasks, votes] = await Promise.all([tasksOf(messages), votesOn(messages.filter((m) => m.poll).map((m) => m.id))]);
  return messages.map((m) => ({
    ...m,
    ...(m.shared_task_id && { shared_task: tasks.get(m.shared_task_id) || null }),
    ...(m.poll && { poll: { ...m.poll, votes: votes[m.id] } }),
  }));
};

const MAX_OPTIONS = 10;
const OPTION_LENGTH = 100;
/** The options of a new poll without empty ones, or null when there are not 2 to 10 different ones. */
const pollOptions = (given) => {
  if (!Array.isArray(given) || given.some((o) => typeof o !== 'string')) return null;
  const options = given.map((o) => o.trim().slice(0, OPTION_LENGTH)).filter(Boolean);
  const different = new Set(options.map((o) => o.toLowerCase())).size === options.length;
  return different && options.length >= 2 && options.length <= MAX_OPTIONS ? options : null;
};

module.exports = { withCards, votesOn, pollOptions };
