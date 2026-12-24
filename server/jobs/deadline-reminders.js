const { supabaseAdmin } = require('../config/supabase');
const { pushNotification } = require('../utils/push');
const logger = require('../utils/logger');

// Deadlines are calendar days, so "tomorrow" and "late" need one time zone. Every company uses this one for now.
const TIME_ZONE = 'Asia/Kolkata';
const FROM_HOUR = 9;
const UNTIL_HOUR = 20; // a server that wakes at night does not alert anyone
// Days a task can be late and still get its reminder, for when the server was down. Older tasks stay quiet.
const LATE_DAYS = 3;

const addDays = (day, count) => new Date(Date.parse(`${day}T00:00:00Z`) + count * 86400000).toISOString().slice(0, 10);

/** The calendar day and the hour in the reminder time zone. */
const clock = (now) => ({
  today: new Intl.DateTimeFormat('en-CA', { timeZone: TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now),
  hour: Number(new Intl.DateTimeFormat('en-GB', { timeZone: TIME_ZONE, hour: '2-digit', hourCycle: 'h23' }).format(now)),
});

/** Which reminder a due day gets today, or null. */
const kindOf = (dueOn, today) => {
  if (dueOn === addDays(today, 1)) return 'DUE_TOMORROW';
  return dueOn < today && dueOn >= addDays(today, -LATE_DAYS) ? 'LATE' : null;
};

const dayName = (day) => new Date(`${day}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', timeZone: 'UTC' });

/** One message for everything of one kind, so several tasks do not mean several alerts. */
const wording = (kind, tasks) => {
  const late = kind === 'LATE';
  if (tasks.length === 1) {
    const [{ title, dueOn }] = tasks;
    return late
      ? { title: 'Task is late', message: `'${title}' was due on ${dayName(dueOn)}.` }
      : { title: 'Due tomorrow', message: `'${title}' is due tomorrow.` };
  }
  const names = tasks.slice(0, 2).map((t) => `'${t.title}'`);
  const more = tasks.length - names.length;
  return {
    title: `${tasks.length} tasks ${late ? 'are late' : 'are due tomorrow'}`,
    message: more ? `${names.join(', ')} and ${more} more.` : `${names.join(' and ')}.`,
  };
};

const read = async (query) => {
  const { data, error } = await query;
  if (error) throw error;
  return data;
};

/** Open tasks that need a reminder today, only for people still active in a company that is not suspended. */
const findDue = async (today) => {
  const tasks = await read(supabaseAdmin
    .from('tasks')
    .select('id, title, company_id, assigned_to, deadline')
    // Work in review is waiting for someone else, so its assignee is not reminded.
    .in('status', ['TODO', 'IN_PROGRESS'])
    .not('assigned_to', 'is', null)
    .gte('deadline', `${addDays(today, -LATE_DAYS)}T00:00:00Z`)
    .lt('deadline', `${addDays(today, 2)}T00:00:00Z`));
  const due = tasks
    .map((t) => ({ ...t, dueOn: new Date(t.deadline).toISOString().slice(0, 10) }))
    .map((t) => ({ ...t, kind: kindOf(t.dueOn, today) }))
    .filter((t) => t.kind);
  if (due.length === 0) return [];

  const companyIds = [...new Set(due.map((t) => t.company_id))];
  const [members, companies] = await Promise.all([
    read(supabaseAdmin.from('company_members').select('company_id, user_id').eq('status', 'ACTIVE')
      .in('company_id', companyIds).in('user_id', [...new Set(due.map((t) => t.assigned_to))])),
    read(supabaseAdmin.from('companies').select('id, status').in('id', companyIds)),
  ]);
  const active = new Set(members.map((m) => `${m.company_id}|${m.user_id}`));
  const suspended = new Set(companies.filter((c) => c.status === 'SUSPENDED').map((c) => c.id));
  return due.filter((t) => active.has(`${t.company_id}|${t.assigned_to}`) && !suspended.has(t.company_id));
};

let running = false;

/**
 * Sends the day's reminders. Safe to run as often as you like: each one is first recorded in task_reminders, whose
 * unique key lets it through once per task, person, kind and due day. A moved deadline can remind again.
 * Returns how many notifications were created.
 */
const sendDeadlineReminders = async (io, now = new Date()) => {
  const { today, hour } = clock(now);
  if (running || hour < FROM_HOUR || hour >= UNTIL_HOUR) return 0;
  running = true;
  let sent = 0;
  try {
    const due = await findDue(today);
    if (due.length === 0) return 0;

    const claimed = await read(supabaseAdmin
      .from('task_reminders')
      .upsert(
        due.map((t) => ({ task_id: t.id, user_id: t.assigned_to, kind: t.kind, due_on: t.dueOn })),
        { onConflict: 'task_id,user_id,kind,due_on', ignoreDuplicates: true },
      )
      .select('id, task_id')); // only the new ones come back
    const claimOf = new Map(claimed.map((c) => [c.task_id, c.id]));

    const groups = new Map();
    due.filter((t) => claimOf.has(t.id)).forEach((t) => {
      const key = `${t.company_id}|${t.assigned_to}|${t.kind}`;
      groups.set(key, [...(groups.get(key) || []), t]);
    });

    for (const tasks of groups.values()) {
      const [{ company_id, assigned_to, kind, id }] = tasks;
      const { data: notification, error } = await supabaseAdmin
        .from('notifications')
        .insert({
          user_id: assigned_to,
          company_id,
          ...wording(kind, tasks),
          type: kind === 'LATE' ? 'TASK_LATE' : 'TASK_DUE',
          link: '/tasks',
          is_read: false,
          related_entity_id: tasks.length === 1 ? id : null,
          entity_type: 'TASK',
        })
        .select()
        .single();
      if (error) {
        // Give the claim back, so the next run tries again.
        logger.error('reminder_failed', { message: error.message });
        await supabaseAdmin.from('task_reminders').delete().in('id', tasks.map((t) => claimOf.get(t.id)));
        continue;
      }
      sent += 1;
      io?.to(`user_${assigned_to}`).emit('notification', notification);
      pushNotification(notification);
    }
    if (sent) logger.info('reminders_sent', { count: sent });
  } catch (error) {
    logger.error('reminders_failed', { message: error.message });
  } finally {
    running = false;
  }
  return sent;
};

module.exports = { sendDeadlineReminders, clock, kindOf, wording };
