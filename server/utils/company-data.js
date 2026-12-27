const { supabaseAdmin } = require('../config/supabase');
const { allRows } = require('./rows');

// Everything or an error: this may be the last copy its owner takes.
const MOST = 200000;
const words = (value) => { const text = String(value || '').toLowerCase().replace(/_/g, ' '); return text.charAt(0).toUpperCase() + text.slice(1); };
const taskStatus = (value) => (value === 'TODO' ? 'To do' : words(value));
const day = (value) => (value ? String(value).slice(0, 10) : '');
const number = (value) => (value === null || value === undefined ? '' : Number(value));

/**
 * What an owner can take along, as sheets of rows: [{ name, rows: [[header…], [cell…]…] }]. Times are ISO text in UTC,
 * which the app writes in the owner's own time (client/src/utils/xlsx.js).
 */
const companyData = async (companyId) => {
  const { data: company, error: companyError } = await supabaseAdmin.from('companies').select('task_fields').eq('id', companyId).single();
  if (companyError) throw companyError;
  const fields = company.task_fields || [];
  const answer = (value) => (value === undefined ? '' : value === true ? 'Yes' : value === false ? 'No' : value);
  const rows = async (table, columns, order = 'created_at') => {
    const all = await allRows(() => supabaseAdmin.from(table).select(columns).eq('company_id', companyId).order(order).order('id'), MOST);
    if (all.length >= MOST) throw new Error(`${table} is too large to download`);
    return all;
  };
  const [members, departments, projects, tasks, attendance, leaves, cycles, objectives, results, entries, customers, services, sales, paid, items, counts] = await Promise.all([
    rows('company_members', 'id, user_id, role, status, department_id, joined_at', 'joined_at'),
    rows('departments', 'id, name'),
    rows('projects', 'id, name'),
    rows('tasks', 'id, title, description, customer, project_id, assigned_to, created_by, status, priority, deadline, created_at, submitted_at, reviewed_at, verification_status, details'),
    rows('attendance', 'id, user_id, date, clock_in, clock_out, duration_minutes, status', 'date'),
    rows('leaves', 'id, user_id, leave_type, start_date, end_date, reason, status, reviewed_by, reviewer_comment'),
    rows('okr_cycles', 'id, name'),
    rows('objectives', 'id, cycle_id, title, level, owner_id, status, repeats, start_date, end_date'),
    rows('key_results', 'id, objective_id, owner_id, title, unit, start_value, target_value, current_value, due_date'),
    rows('goal_entries', 'id, key_result_id, user_id, day, amount, note', 'day'),
    rows('customers', 'id, name, phone, address, note'),
    rows('services', 'id, name, price, active'),
    allRows(() => supabaseAdmin.from('task_sales').select('task_id, items, total').eq('company_id', companyId).order('task_id'), MOST),
    rows('pay_months', 'id, user_id, month, lines, total, currency, paid_at', 'month'),
    rows('pay_items', 'id, name'),
    rows('work_counts', 'id, item_id, user_id, day, qty, checked', 'day'),
  ]);

  // Names of everyone who appears anywhere, also of people who left.
  const ids = [...new Set([
    ...members.map((m) => m.user_id), ...tasks.flatMap((t) => [t.assigned_to, t.created_by]), ...attendance.map((a) => a.user_id),
    ...leaves.flatMap((l) => [l.user_id, l.reviewed_by]), ...objectives.map((o) => o.owner_id), ...results.map((r) => r.owner_id), ...entries.map((e) => e.user_id), ...paid.map((p) => p.user_id), ...counts.map((c) => c.user_id),
  ].filter(Boolean))];
  const names = new Map();
  for (let from = 0; from < ids.length; from += 100) {
    const { data, error } = await supabaseAdmin.from('profiles').select('id, name, username').in('id', ids.slice(from, from + 100));
    if (error) throw error;
    data.forEach((p) => names.set(p.id, p.name || p.username));
  }
  const person = (id) => names.get(id) || '';
  const lookup = (list, column = 'name') => { const map = new Map(list.map((x) => [x.id, x[column]])); return (id) => map.get(id) || ''; };
  const department = lookup(departments);
  const project = lookup(projects);
  const cycle = lookup(cycles);
  const REPEATS = { WEEK: 'Every week', MONTH: 'Every month', QUARTER: 'Every quarter' };
  const period = (o) => cycle(o.cycle_id) || REPEATS[o.repeats] || (o.end_date ? `${o.start_date} to ${o.end_date}` : '');
  const result = lookup(results, 'title');
  const item = lookup(items);
  const soldFor = new Map(sales.map((s) => [s.task_id, s]));
  const sale = (id) => soldFor.get(id);
  const objective = new Map(objectives.map((o) => [o.id, o]));
  const withResults = new Set(results.map((r) => r.objective_id));

  return [
    { name: 'Tasks', rows: [
      ['Task', 'Description', 'Customer', 'Project', 'Who does it', 'Made by', 'Status', 'Priority', 'Due', 'Made on', 'Sent for review', 'Reviewed', 'Review', 'Price', 'What for', ...fields.map((f) => f.name)],
      ...tasks.map((t) => [t.title, t.description, t.customer, project(t.project_id), person(t.assigned_to), person(t.created_by), taskStatus(t.status), words(t.priority),
        day(t.deadline), t.created_at, t.submitted_at, t.reviewed_at, t.verification_status === 'NONE' ? '' : words(t.verification_status),
        number(sale(t.id)?.total), (sale(t.id)?.items || []).map((i) => (i.qty === 1 ? i.name : `${i.qty} x ${i.name}`)).join(', '), ...fields.map((f) => answer(t.details?.[f.id]))]),
    ] },
    { name: 'Customers', rows: [
      ['Name', 'Phone', 'Address', 'Note'],
      ...customers.map((c) => [c.name, c.phone, c.address, c.note]),
    ] },
    { name: 'Price list', rows: [
      ['What', 'Price', 'Still offered'],
      ...services.map((s) => [s.name, number(s.price), s.active ? 'Yes' : 'No']),
    ] },
    { name: 'People', rows: [
      ['Name', 'Role', 'Department', 'Joined', 'Still here'],
      ...members.map((m) => [person(m.user_id), words(m.role), department(m.department_id), day(m.joined_at), m.status === 'ACTIVE' ? 'Yes' : 'No']),
    ] },
    { name: 'Attendance', rows: [
      ['Day', 'Name', 'Came in', 'Left', 'Minutes', 'Status'],
      ...attendance.map((a) => [day(a.date), person(a.user_id), a.clock_in, a.clock_out, number(a.duration_minutes), words(a.status)]),
    ] },
    { name: 'Leave', rows: [
      ['Name', 'Kind', 'From', 'To', 'Reason', 'Status', 'Decided by', 'Comment'],
      ...leaves.map((l) => [person(l.user_id), words(l.leave_type), day(l.start_date), day(l.end_date), l.reason, words(l.status), person(l.reviewed_by), l.reviewer_comment]),
    ] },
    { name: 'Paid', rows: [ // only an owner can take this along
      ['Month', 'Name', 'Paid', 'Currency', 'Marked on'],
      ...paid.map((p) => [String(p.month).slice(0, 7), person(p.user_id), number(p.total), p.currency, p.paid_at]),
    ] },
    { name: 'Daily count', rows: [
      ['Day', 'Name', 'What', 'How many', 'Checked'],
      ...counts.map((c) => [day(c.day), person(c.user_id), item(c.item_id), number(c.qty), c.checked ? 'Yes' : 'No']),
    ] },
    { name: 'Goals', rows: [
      ['Period', 'Goal', 'Level', 'Goal owner', 'Status', 'Key result', 'Key result owner', 'Start', 'Now', 'Target', 'Unit', 'Due'],
      ...results.map((r) => {
        const o = objective.get(r.objective_id) || {};
        return [period(o), o.title, words(o.level), person(o.owner_id), words(o.status), r.title, person(r.owner_id),
          number(r.start_value), number(r.current_value), number(r.target_value), r.unit, day(r.due_date)];
      }),
      ...objectives.filter((o) => !withResults.has(o.id)).map((o) => [period(o), o.title, words(o.level), person(o.owner_id), words(o.status), '', '', '', '', '', '', '']),
    ] },
    { name: 'Goal amounts', rows: [
      ['Day', 'What', 'Name', 'Amount', 'Note'],
      ...entries.map((e) => [day(e.day), result(e.key_result_id), person(e.user_id), number(e.amount), e.note]),
    ] },
  ].map((sheet) => ({ ...sheet, rows: sheet.rows.map((row) => row.map((cell) => cell ?? '')) }));
};

module.exports = { companyData };
