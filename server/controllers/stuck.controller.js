// "I'm stuck": the person doing a task says why they cannot go on, and whoever can help hears it (docs/staff-screen.md).
const { supabaseAdmin } = require('../config/supabase');
const { requireTask } = require('../utils/access');
const { departmentManagerOf } = require('../utils/departments');
const { pushTo } = require('../utils/push');

// The same reasons as the CHECK in migration 27 and client/src/utils/stuck.js.
const REASONS = {
  MATERIAL: 'Material or tool is missing',
  CUSTOMER: 'The customer is not there',
  HELP: 'Needs help',
  TIME: 'Needs more time',
  OTHER: null, // in the person's own words
};
const MAX_NOTE = 200;
const OPEN = ['TODO', 'IN_PROGRESS'];

/** The department manager and whoever gave the task. When neither can be told, the Owner. */
const helpersOf = async (companyId, task) => {
  const lead = await departmentManagerOf(companyId, task.assigned_to);
  const { data: members, error } = await supabaseAdmin
    .from('company_members').select('user_id, role').eq('company_id', companyId).eq('status', 'ACTIVE');
  if (error) throw error;
  const others = members.filter((m) => m.user_id !== task.assigned_to);
  const near = others.filter((m) => [lead, task.created_by].includes(m.user_id));
  return (near.length ? near : others.filter((m) => m.role === 'OWNER')).map((m) => m.user_id);
};

const tellHelpers = async (req, task, why) => {
  const helpers = await helpersOf(req.company.id, task);
  if (!helpers.length) return;
  const { data: person } = await supabaseAdmin.from('profiles').select('name, username').eq('id', task.assigned_to).maybeSingle();
  const alert = {
    company_id: req.company.id,
    title: `${person?.name || person?.username || 'Someone'} is stuck`,
    message: `${task.title}: ${why}`,
    type: 'TASK_STUCK',
    link: '/dashboard',
  };
  const { data: sent, error } = await supabaseAdmin.from('notifications')
    .insert(helpers.map((userId) => ({ ...alert, user_id: userId, is_read: false, related_entity_id: task.id, entity_type: 'TASK' })))
    .select();
  if (error) throw error;
  sent.forEach((notification) => req.io?.to(`user_${notification.user_id}`).emit('notification', notification));
  pushTo(helpers, { ...alert, urgency: 'high' });
};

/** Only the person doing the task says whether they can go on. */
const ownTask = async (req, res) => {
  const task = await requireTask(req, res, req.params.taskId);
  if (!task) return null;
  if (task.assigned_to !== req.user.id) {
    res.status(403).json({ success: false, message: 'Only the person doing this task can say that.' });
    return null;
  }
  return task;
};

exports.setStuck = async (req, res) => {
  try {
    const { reason } = req.body;
    const note = typeof req.body.note === 'string' ? req.body.note.trim() : '';
    if (typeof reason !== 'string' || !Object.hasOwn(REASONS, reason)) {
      return res.status(400).json({ success: false, message: 'Choose what is stopping you.' });
    }
    if (reason === 'OTHER' && !note) {
      return res.status(400).json({ success: false, message: 'Write what is stopping you.' });
    }
    if (note.length > MAX_NOTE) {
      return res.status(400).json({ success: false, message: `Use up to ${MAX_NOTE} characters.` });
    }
    const task = await ownTask(req, res);
    if (!task) return;

    // The status is part of the condition: work that was finished a moment ago is not stuck.
    const { data: saved, error } = await supabaseAdmin.from('tasks')
      .update({ stuck_reason: reason, stuck_note: reason === 'OTHER' ? note : null, stuck_at: task.stuck_at || new Date().toISOString() })
      .eq('id', task.id).eq('company_id', req.company.id).eq('assigned_to', req.user.id).in('status', OPEN)
      .select('id');
    if (error) throw error;
    if (!saved.length) return res.status(409).json({ success: false, message: 'This task is already finished or with your manager.' });

    // It is saved: a failed alert must not look like a failed tap. A changed reason does not alert again.
    if (!task.stuck_reason) await tellHelpers(req, task, REASONS[reason] || note).catch((e) => console.error('Stuck alert error:', e.message));
    res.status(200).json({ success: true, message: task.stuck_reason ? 'Reason changed.' : 'Your manager has been told.' });
  } catch (error) {
    console.error('Set stuck error:', error.message);
    res.status(500).json({ success: false, message: 'Could not send that. Please try again.' });
  }
};

exports.clearStuck = async (req, res) => {
  try {
    const task = await ownTask(req, res);
    if (!task) return;
    const { error } = await supabaseAdmin.from('tasks')
      .update({ stuck_reason: null, stuck_note: null, stuck_at: null })
      .eq('id', task.id).eq('company_id', req.company.id).eq('assigned_to', req.user.id);
    if (error) throw error;
    res.status(200).json({ success: true, message: 'Good, you can go on.' });
  } catch (error) {
    console.error('Clear stuck error:', error.message);
    res.status(500).json({ success: false, message: 'Could not save that. Please try again.' });
  }
};
