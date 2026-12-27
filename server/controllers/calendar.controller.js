const { supabaseAdmin } = require('../config/supabase');
const { actorRole } = require('../utils/roles');
const { visibleIds } = require('../utils/permissions');
const { visibleProjectIds } = require('../utils/projects');
const { dayOf } = require('../utils/clock');

const read = async (query) => {
  const { data, error } = await query;
  if (error) throw error;
  return data;
};

/** The first day of a month written YYYY-MM, and of the month after it. */
const monthRange = (month) => {
  const [year, number] = month.split('-').map(Number);
  return [`${month}-01`, new Date(Date.UTC(year, number, 1)).toISOString().slice(0, 10)];
};

/**
 * One month: tasks and projects by due day, approved leave, and the days the company is closed. Everyone gets what they may see on the screens of
 * their own: an employee their tasks, projects and leave, and those of the people they manage.
 */
exports.getMonth = async (req, res) => {
  const { month } = req.query;
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month || '')) return res.status(400).json({ success: false, message: 'Choose a month.' });
  try {
    const [first, next] = monthRange(month);
    const companyId = req.company.id;
    const employee = actorRole(req) === 'EMPLOYEE';
    const mine = [req.user.id, ...(req.team?.userIds || [])];
    const due = (query) => query.eq('company_id', companyId).gte('deadline', `${first}T00:00:00Z`).lt('deadline', `${next}T00:00:00Z`);

    let taskQuery = due(supabaseAdmin.from('tasks').select('id, title, status, stage, deadline, assigned_to, projects(name)'));
    let leaveQuery = supabaseAdmin.from('leaves').select('id, user_id, start_date, end_date')
      .eq('company_id', companyId).eq('status', 'APPROVED').lt('start_date', next).gte('end_date', first);
    if (employee) taskQuery = taskQuery.in('assigned_to', mine);
    const whose = visibleIds(req, 'ATTENDANCE_SEE', 'LEAVE_DECIDE');
    if (whose) leaveQuery = leaveQuery.in('user_id', whose);
    const [tasks, projects, leaves, members, visible, holidays] = await Promise.all([
      read(taskQuery.order('title', { ascending: true })),
      read(due(supabaseAdmin.from('projects').select('id, name, status, deadline')).order('name', { ascending: true })),
      read(leaveQuery.order('start_date', { ascending: true })),
      read(supabaseAdmin.from('company_members').select('user_id').eq('company_id', companyId).eq('status', 'ACTIVE')),
      employee ? visibleProjectIds(companyId, req.user.id) : null,
      read(supabaseAdmin.from('holidays').select('day, name').eq('company_id', companyId).gte('day', first).lt('day', next)),
    ]);

    const active = new Set(members.map((m) => m.user_id));
    const away = leaves.filter((l) => active.has(l.user_id)); // someone who left the company is not "away"
    const ids = [...new Set([...tasks.map((t) => t.assigned_to), ...away.map((l) => l.user_id)].filter(Boolean))];
    const people = ids.length ? await read(supabaseAdmin.from('profiles').select('id, name, avatar_url').in('id', ids)) : [];
    const person = (id) => people.find((p) => p.id === id) || null;

    res.status(200).json({
      success: true,
      tasks: tasks.map((t) => ({ id: t.id, title: t.title, status: t.status, stage: t.stage ?? null, due: dayOf(t.deadline), project: t.projects?.name || null, person: person(t.assigned_to) })),
      projects: projects.filter((p) => !visible || visible.has(p.id)).map((p) => ({ id: p.id, name: p.name, status: p.status, due: dayOf(p.deadline) })),
      holidays,
      away: away.map((l) => ({ id: l.id, person: person(l.user_id), start: l.start_date, end: l.end_date })),
    });
  } catch (error) {
    console.error('Calendar Error:', error.message);
    res.status(500).json({ success: false, message: 'Could not load the calendar. Try again.' });
  }
};
