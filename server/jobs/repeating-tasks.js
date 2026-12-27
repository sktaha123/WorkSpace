const { supabaseAdmin } = require('../config/supabase');
const { isOpen } = require('../config/closing');
const { pushNotification } = require('../utils/push');
const { addProjectMembers } = require('../utils/projects');
const { readGoalLink } = require('../utils/goals');
const { announce } = require('../utils/live');
const { MANAGER_ROLES } = require('../utils/roles');
const { clock, addDays } = require('../utils/clock');
const { plan } = require('../utils/repeats');
const { addSteps } = require('../utils/steps');
const { closedOn } = require('../utils/holidays');
const { saveSale } = require('../utils/sales');
const logger = require('../utils/logger');

const FROM_HOUR = 9;
const UNTIL_HOUR = 20; // as for the reminders: nobody is alerted at night
const ALREADY_THERE = '23505'; // unique key (repeat_id, repeat_on)

const read = async (query) => {
  const { data, error } = await query;
  if (error) throw error;
  return data;
};

const notify = async (io, rows) => {
  if (!rows.length) return;
  const notifications = await read(supabaseAdmin.from('notifications').insert(rows.map((row) => ({ ...row, link: '/tasks', is_read: false, entity_type: 'TASK' }))).select());
  notifications.forEach((notification) => {
    io?.to(`user_${notification.user_id}`).emit('notification', notification);
    pushNotification(notification);
  });
};

const isActive = async (companyId, userId) => Boolean(userId) && (await read(supabaseAdmin.from('company_members').select('user_id')
  .eq('company_id', companyId).eq('user_id', userId).eq('status', 'ACTIVE'))).length > 0;

/** The person has left: stop, and tell whoever set it up, or else the company's managers. */
const pause = async (io, repeat) => {
  const paused = await read(supabaseAdmin.from('task_repeats').update({ paused: true })
    .eq('id', repeat.id).eq('paused', false).select('id'));
  if (!paused.length) return;
  const people = await isActive(repeat.company_id, repeat.created_by)
    ? [repeat.created_by]
    : (await read(supabaseAdmin.from('company_members').select('user_id').eq('company_id', repeat.company_id)
      .eq('status', 'ACTIVE').in('role', MANAGER_ROLES))).map((m) => m.user_id);
  await notify(io, people.map((userId) => ({
    user_id: userId,
    company_id: repeat.company_id,
    title: 'Repeating task paused',
    message: `'${repeat.title}' has nobody to do it, because the person left. Choose someone else in My work, under Repeating.`,
    type: 'TASK_REPEAT_PAUSED',
  })));
};

/** The steps of the newest task of this repeat, so a checklist comes back too. */
const copySteps = async (repeat, task) => {
  const [previous] = await read(supabaseAdmin.from('tasks').select('id').eq('repeat_id', repeat.id)
    .neq('id', task.id).order('repeat_on', { ascending: false }).limit(1));
  if (!previous) return;
  const steps = await read(supabaseAdmin.from('subtasks').select('title').eq('task_id', previous.id).order('created_at', { ascending: true }));
  await addSteps(task, steps.map((s) => s.title), repeat.created_by);
};

/** Makes the task due on `due`. Null when it was made before, also by another server. */
const make = async (repeat, due) => {
  // A goal that was archived, or whose cycle has closed, takes no new work.
  const goal = await readGoalLink(repeat.company_id, repeat.objective_id);
  const { data: task, error } = await supabaseAdmin.from('tasks').insert({
    company_id: repeat.company_id,
    project_id: repeat.project_id,
    customer: repeat.customer || null,
    objective_id: goal.value || null,
    title: repeat.title,
    description: repeat.description,
    status: 'TODO',
    priority: repeat.priority,
    deadline: due,
    effort_points: repeat.effort_points,
    assigned_to: repeat.assigned_to,
    checklists: [],
    permissions: repeat.permissions,
    details: repeat.details || {},
    created_by: repeat.created_by,
    repeat_id: repeat.id,
    repeat_on: due,
  }).select('id, title, company_id, assigned_to, repeat_on').single();
  if (error?.code === ALREADY_THERE) return null;
  if (error) throw error;
  // The task stands even if these fail.
  await copySteps(repeat, task).catch((e) => logger.error('repeat_steps_failed', { message: e.message }));
  if (repeat.items?.length) await saveSale(task, repeat.items).catch((e) => logger.error('repeat_prices_failed', { message: e.message }));
  if (repeat.project_id) await addProjectMembers(repeat.project_id, [repeat.assigned_to]).catch((e) => logger.error('repeat_member_failed', { message: e.message }));
  return task;
};

/** A task of several days a week is left out on a day the company is closed. One a week or a month is not: it would be missed for long. */
const isLeftOut = async ({ company_id: companyId, weekdays }, due) => weekdays?.length > 1 && (await closedOn([companyId], [due]))(companyId, due);

/** The task this repeat owes today, or null. */
const run = async (io, repeat, today) => {
  if (!(await isActive(repeat.company_id, repeat.assigned_to))) {
    await pause(io, repeat);
    return null;
  }
  // The server may have been away: days that passed are skipped, not made up for.
  const { next_due: due, next_on: from } = repeat.next_due >= today ? repeat : plan(repeat, null, today);
  const ready = from <= today;
  const task = ready && !(await isLeftOut(repeat, due)) ? await make(repeat, due) : null;
  await read(supabaseAdmin.from('task_repeats')
    .update(ready ? plan(repeat, due, today) : { next_due: due, next_on: from })
    .eq('id', repeat.id).eq('next_due', repeat.next_due).select('id')); // not if someone changed it meanwhile
  return task;
};

const dueText = (day, today) => {
  if (day === today) return 'due today';
  if (day === addDays(today, 1)) return 'due tomorrow';
  return `due ${new Date(`${day}T00:00:00Z`).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' })}`;
};

/** One message per person, however many tasks came back today. */
const wording = (tasks, today) => {
  if (tasks.length === 1) return { title: 'New task', message: `'${tasks[0].title}' is ${dueText(tasks[0].repeat_on, today)}.` };
  const names = tasks.slice(0, 2).map((t) => `'${t.title}'`);
  const more = tasks.length - names.length;
  return { title: `${tasks.length} new tasks`, message: more ? `${names.join(', ')} and ${more} more.` : `${names.join(' and ')}.` };
};

let running = false;

/** Makes the tasks that come back today, from 9:00. Safe to run as often as you like. Returns how many were made. */
const makeRepeatingTasks = async (io, now = new Date()) => {
  const { today, hour } = clock(now);
  if (running || hour < FROM_HOUR || hour >= UNTIL_HOUR) return 0;
  running = true;
  const made = [];
  try {
    const repeats = await read(supabaseAdmin.from('task_repeats').select('*').eq('paused', false).lte('next_on', today));
    if (!repeats.length) return 0;
    const companies = await read(supabaseAdmin.from('companies').select('id, status').in('id', [...new Set(repeats.map((r) => r.company_id))]));
    const suspended = new Set(companies.filter((c) => !isOpen(c)).map((c) => c.id));
    for (const repeat of repeats.filter((r) => !suspended.has(r.company_id))) {
      try {
        const task = await run(io, repeat, today);
        if (task) made.push(task);
      } catch (error) {
        logger.error('repeat_failed', { message: error.message }); // the next run tries again
      }
    }

    const people = new Map();
    made.forEach((task) => {
      const key = `${task.company_id}|${task.assigned_to}`;
      people.set(key, [...(people.get(key) || []), task]);
    });
    await notify(io, [...people.values()].map((tasks) => ({
      user_id: tasks[0].assigned_to,
      company_id: tasks[0].company_id,
      ...wording(tasks, today),
      type: 'TASK_ASSIGNED',
      related_entity_id: tasks.length === 1 ? tasks[0].id : null,
    })));
    new Set(made.map((t) => t.company_id)).forEach((companyId) => announce(io, companyId, 'tasks'));
    if (made.length) logger.info('repeating_tasks_made', { count: made.length });
  } catch (error) {
    logger.error('repeating_tasks_failed', { message: error.message });
  } finally {
    running = false;
  }
  return made.length;
};

module.exports = { makeRepeatingTasks };
