// The customer list (docs/customers.md): who the work is for, how to reach them, and what was done for them.
const { supabaseAdmin } = require('../config/supabase');
const { isUuid } = require('../utils/input');
const { allRows } = require('../utils/rows');
const { can } = require('../utils/permissions');
const { cents } = require('../utils/sales');
const { doneAt } = require('../utils/weekly-summary');

const LIMITS = { name: 80, phone: 25, address: 300, note: 1000 };
const NAMES = { name: 'name', phone: 'phone number', address: 'address', note: 'note' };
const FIELDS = 'id, name, phone, address, note, created_at';
const MOST = 5000;
const SHOWN = 50; // the newest work of one customer
const TAKEN = '23505';

const refuse = (res, code, message, more) => res.status(code).json({ success: false, message, ...more });
const failed = (res, error, message) => {
  console.error('Customer error:', error.message);
  refuse(res, 500, message);
};
const run = async (query) => {
  const { data, error } = await query;
  if (error) throw error;
  return data;
};
const tidy = (value) => (typeof value === 'string' ? value.trim() : '');

/** What was sent about a customer: { value } with only the fields that were sent, or { error }. */
const readCustomer = (body, { creating = false } = {}) => {
  const value = {};
  for (const key of Object.keys(LIMITS)) {
    if (body[key] === undefined && !(creating && key === 'name')) continue;
    const text = key === 'name' ? tidy(body[key]).replace(/\s+/g, ' ') : tidy(body[key]);
    if (text.length > LIMITS[key]) return { error: `The ${NAMES[key]} can have up to ${LIMITS[key]} letters.` };
    value[key] = text || null;
  }
  if ('name' in value && !value.name) return { error: "Write the customer's name." };
  if (value.phone) {
    const digits = value.phone.replace(/\D/g, '').length;
    if (!/^[+0-9][0-9 ()./-]*$/.test(value.phone) || digits < 5 || digits > 15) return { error: 'The phone number is not valid.' };
  }
  return { value };
};
exports.readCustomer = readCustomer;

const find = async (req, id) => (isUuid(id)
  ? run(supabaseAdmin.from('customers').select(FIELDS).eq('id', id).eq('company_id', req.company.id).maybeSingle()) : null);

/** Someone with this name is in the list already. The screen offers to open them, or to join the two. */
const nameTaken = async (req, res, name) => {
  const all = await allRows(() => supabaseAdmin.from('customers').select('id, name').eq('company_id', req.company.id).order('id'), MOST);
  const other = all.find((c) => c.name.toLowerCase() === name.toLowerCase());
  return refuse(res, 409, `${name} is in the list already.`, { other: other || null });
};

// GET /customers
exports.getCustomers = async (req, res) => {
  try {
    const [customers, work] = await Promise.all([
      allRows(() => supabaseAdmin.from('customers').select(FIELDS).eq('company_id', req.company.id).order('name').order('id'), MOST),
      allRows(() => supabaseAdmin.rpc('customer_work', { p_company: req.company.id }).order('customer_id'), MOST),
    ]);
    const by = new Map(work.map((w) => [w.customer_id, w]));
    res.status(200).json({ success: true, customers: customers.map((c) => {
      const { open = 0, done = 0, last_at: lastAt = null } = by.get(c.id) || {};
      return { ...c, open, done, last_at: lastAt };
    }) });
  } catch (error) { failed(res, error, 'The customers did not load.'); }
};

// GET /customers/:customerId   With their newest work and what they answered.
exports.getCustomer = async (req, res) => {
  try {
    const customer = await find(req, req.params.customerId);
    if (!customer) return refuse(res, 404, 'This customer is no longer here.');
    const mine = (columns, options) => supabaseAdmin.from('tasks').select(columns, options).eq('company_id', req.company.id).eq('customer_id', customer.id);
    const [open, done, { count, error }] = await Promise.all([
      run(mine('id, title, status, stage, deadline, assigned_to, stuck_reason').neq('status', 'COMPLETED').order('deadline', { ascending: true, nullsFirst: false }).limit(SHOWN)),
      run(mine('id, title, status, assigned_to, submitted_at, reviewed_at, updated_at, photos:task_photos(id)').eq('status', 'COMPLETED').order('updated_at', { ascending: false }).limit(SHOWN)),
      mine('id', { count: 'exact', head: true }).eq('status', 'COMPLETED'),
    ]);
    if (error) throw error;
    const sold = can(req, 'PRICES_SEE') ? await allRows(() => mine('id, sale:task_sales!inner(total)').eq('status', 'COMPLETED').order('id'), MOST) : [];
    const people = [...new Set([...open, ...done].map((t) => t.assigned_to).filter(Boolean))];
    const [profiles, answers] = await Promise.all([
      people.length ? run(supabaseAdmin.from('profiles').select('id, name, username, avatar_url').in('id', people)) : [],
      done.length ? run(supabaseAdmin.from('receipts').select('task_id, answer, answer_note, answered_at, settled_at').in('task_id', done.map((t) => t.id))
        .not('answer', 'is', null).order('answered_at', { ascending: false })) : [],
    ]);
    const person = (id) => { const p = profiles.find((x) => x.id === id); return p ? { name: p.name || p.username, avatar_url: p.avatar_url } : null; };
    res.status(200).json({ success: true, customer: {
      ...customer,
      open: open.map(({ assigned_to: id, ...t }) => ({ ...t, person: person(id) })),
      done: done.map((t) => ({
        id: t.id, title: t.title, person: person(t.assigned_to), at: t.submitted_at || doneAt(t)?.toISOString() || t.updated_at,
        photo_count: t.photos?.length || 0, answer: answers.find((a) => a.task_id === t.id) || null,
      })).sort((a, b) => String(b.at).localeCompare(String(a.at))),
      done_count: count || 0,
      sold: cents(sold.reduce((sum, t) => sum + Number(t.sale.total), 0)),
    } });
  } catch (error) { failed(res, error, 'This customer did not load.'); }
};

// POST /customers   { name, phone, address, note }
exports.createCustomer = async (req, res) => {
  try {
    const { value, error } = readCustomer(req.body, { creating: true });
    if (error) return refuse(res, 400, error);
    const { data: customer, error: saveError } = await supabaseAdmin.from('customers')
      .insert({ ...value, company_id: req.company.id, created_by: req.user.id }).select(FIELDS).single();
    if (saveError?.code === TAKEN) return await nameTaken(req, res, value.name);
    if (saveError) throw saveError;
    res.status(201).json({ success: true, customer });
  } catch (error) { failed(res, error, 'Could not save the customer.'); }
};

// PATCH /customers/:customerId   A new name goes on all their work too.
exports.updateCustomer = async (req, res) => {
  try {
    const { value, error } = readCustomer(req.body);
    if (error) return refuse(res, 400, error);
    const before = await find(req, req.params.customerId);
    if (!before) return refuse(res, 404, 'This customer is no longer here.');
    const { name, ...rest } = value;
    if (name && name !== before.name) {
      const { error: nameError } = await supabaseAdmin.rpc('rename_customer', { p_company: req.company.id, p_customer: before.id, p_name: name });
      if (nameError?.code === TAKEN) return await nameTaken(req, res, name);
      if (nameError) throw nameError;
    }
    if (Object.keys(rest).length) await run(supabaseAdmin.from('customers').update(rest).eq('id', before.id).eq('company_id', req.company.id));
    res.status(200).json({ success: true, customer: await find(req, before.id) });
  } catch (error) { failed(res, error, 'Could not save the customer.'); }
};

// POST /customers/:customerId/join   { into }   The work of the first goes to the second, and the first is gone.
exports.joinCustomers = async (req, res) => {
  try {
    const [from, into] = [req.params.customerId, req.body.into];
    if (!isUuid(from) || !isUuid(into) || from === into) return refuse(res, 400, 'Choose another customer.');
    const joined = await run(supabaseAdmin.rpc('join_customers', { p_company: req.company.id, p_from: from, p_into: into }));
    if (!joined) return refuse(res, 404, 'This customer is no longer here.');
    res.status(200).json({ success: true, customer: await find(req, into) });
  } catch (error) { failed(res, error, 'Could not join them.'); }
};

// DELETE /customers/:customerId   Only without work: that would come back without a name to look under.
exports.deleteCustomer = async (req, res) => {
  try {
    const customer = await find(req, req.params.customerId);
    if (!customer) return refuse(res, 404, 'This customer is no longer here.');
    for (const table of ['tasks', 'task_repeats']) {
      const { count, error } = await supabaseAdmin.from(table).select('id', { count: 'exact', head: true }).eq('company_id', req.company.id).eq('customer_id', customer.id);
      if (error) throw error;
      if (count) return refuse(res, 409, 'There is work for this customer, so they stay. You can empty the phone and the address.');
    }
    await run(supabaseAdmin.from('customers').delete().eq('id', customer.id).eq('company_id', req.company.id));
    res.status(200).json({ success: true });
  } catch (error) { failed(res, error, 'Could not delete the customer.'); }
};
