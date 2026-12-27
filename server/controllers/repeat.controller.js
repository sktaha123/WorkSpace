const { supabaseAdmin } = require('../config/supabase');
const { can } = require('../utils/permissions');
const { findInCompany, areActiveMembers } = require('../utils/access');
const { manages } = require('../utils/departments');
const { clock } = require('../utils/clock');
const { isDay } = require('../utils/input');
const { TASK_PRIORITIES, lower, normalizeEnum } = require('../utils/enums');
const { readItems, ownServices } = require('../utils/sales');
const { plan, readSchedule, dayNumber } = require('../utils/repeats');

const MAX_TITLE = 200; // as for a task

/** Company managers change every repeat, a department manager those they made, as with deleting tasks. */
const requireRepeat = async (req, res) => {
  const repeat = await findInCompany('task_repeats', req.params.repeatId, req.company.id);
  if (repeat && (can(req, 'TASKS_GIVE') || repeat.created_by === req.user.id)) return repeat;
  res.status(404).json({ success: false, message: 'Repeating task not found.' });
  return null;
};

/** The due day of the newest task a repeat made, or null. */
const lastDue = async (repeatId) => {
  const { data, error } = await supabaseAdmin.from('tasks').select('repeat_on')
    .eq('repeat_id', repeatId).order('repeat_on', { ascending: false }).limit(1);
  if (error) throw error;
  return data[0]?.repeat_on || null;
};

exports.getRepeats = async (req, res) => {
  try {
    let query = supabaseAdmin.from('task_repeats').select('*, projects(id, name)')
      .eq('company_id', req.company.id).order('next_due', { ascending: true });
    if (!can(req, 'TASKS_GIVE')) query = query.eq('created_by', req.user.id);
    const { data: repeats, error } = await query;
    if (error) throw error;

    const ids = [...new Set(repeats.map((r) => r.assigned_to).filter(Boolean))];
    const { data: people, error: peopleError } = ids.length
      ? await supabaseAdmin.from('profiles').select('id, name, avatar_url').in('id', ids)
      : { data: [], error: null };
    if (peopleError) throw peopleError;
    res.status(200).json({
      success: true,
      repeats: repeats.map(({ items, ...r }) => ({ ...r, ...(can(req, 'PRICES_SEE') && { items }), assignee: people.find((p) => p.id === r.assigned_to) || null })),
    });
  } catch (error) {
    console.error('Get Repeats Error:', error.message);
    res.status(500).json({ success: false, message: 'Could not load the repeating tasks. Try again.' });
  }
};

/** Changes the tasks still to come. Those already made stay as they are. */
exports.updateRepeat = async (req, res) => {
  try {
    const repeat = await requireRepeat(req, res);
    if (!repeat) return;
    const refuse = (message, status = 400) => res.status(status).json({ success: false, message });
    const { title, priority, assignedTo, schedule, nextDue, paused } = req.body;
    const changes = {};

    if (title !== undefined) {
      if (typeof title !== 'string' || !title.trim()) return refuse('Task title is required.');
      if (title.trim().length > MAX_TITLE) return refuse(`Use up to ${MAX_TITLE} letters for the title.`);
      changes.title = title.trim();
    }
    if (priority !== undefined) {
      changes.priority = normalizeEnum(priority, TASK_PRIORITIES, lower);
      if (!changes.priority) return refuse(`Priority must be one of: ${TASK_PRIORITIES.join(', ')}.`);
    }
    if (assignedTo !== undefined) {
      if (!(await areActiveMembers(req.company.id, [assignedTo]))) return refuse('Assignee must be an active member.');
      if (!can(req, 'TASKS_GIVE') && !manages(req, assignedTo)) return refuse('You can give tasks only to people in your department.', 403);
      changes.assigned_to = assignedTo;
    }
    if (req.body.items !== undefined) {
      if (!can(req, 'PRICES_SEE')) return refuse('You cannot change prices.', 403);
      const items = readItems(req.body.items);
      if (items.error) return refuse(items.error);
      changes.items = await ownServices(req.company.id, items.value);
    }
    if (paused !== undefined) {
      if (typeof paused !== 'boolean') return refuse('Paused must be true or false.');
      changes.paused = paused;
      const person = changes.assigned_to || repeat.assigned_to;
      if (!paused && !(person && await areActiveMembers(req.company.id, [person]))) return refuse('Choose someone who is in the company first.');
    }

    const { today } = clock();
    if (nextDue !== undefined && (!isDay(nextDue) || nextDue < today)) return refuse('The next due date must be today or later.');
    if (schedule !== undefined) {
      const read = readSchedule(schedule, nextDue || repeat.next_due);
      if (read.error) return refuse(read.error);
      Object.assign(changes, read.value);
    } else if (nextDue && repeat.frequency === 'MONTH') {
      changes.month_day = dayNumber(nextDue);
    }
    const resumed = repeat.paused && paused === false;
    if (schedule !== undefined || nextDue !== undefined || resumed) {
      const last = await lastDue(repeat.id);
      if (nextDue && last && nextDue <= last) return refuse('There is already a task for that day or a later one.');
      // A repeat that is resumed keeps its next day when that is still to come.
      const kept = schedule === undefined && repeat.next_due >= today ? repeat.next_due : null;
      Object.assign(changes, plan({ ...repeat, ...changes }, last, today, nextDue || kept));
    }
    if (!Object.keys(changes).length) return refuse('Nothing to change.');

    const { data, error } = await supabaseAdmin.from('task_repeats').update(changes)
      .eq('id', repeat.id).eq('company_id', req.company.id).select().single();
    if (error) throw error;
    res.status(200).json({ success: true, message: 'Saved.', repeat: data });
  } catch (error) {
    console.error('Update Repeat Error:', error.message);
    res.status(500).json({ success: false, message: 'Could not save the repeating task. Try again.' });
  }
};

/** Nothing new comes after this. The tasks already made stay. */
exports.deleteRepeat = async (req, res) => {
  try {
    const repeat = await requireRepeat(req, res);
    if (!repeat) return;
    const { error } = await supabaseAdmin.from('task_repeats').delete().eq('id', repeat.id).eq('company_id', req.company.id);
    if (error) throw error;
    res.status(200).json({ success: true, message: 'The task no longer repeats.' });
  } catch (error) {
    console.error('Delete Repeat Error:', error.message);
    res.status(500).json({ success: false, message: 'Could not stop the repeating task. Try again.' });
  }
};
