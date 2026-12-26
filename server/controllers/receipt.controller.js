// The page a customer gets when work is done, and their answer (docs/work-receipts.md).
const crypto = require('crypto');
const { supabaseAdmin } = require('../config/supabase');
const { isOpen } = require('../config/closing');
const { findInCompany } = require('../utils/access');
const { isManager } = require('../utils/roles');
const { manages } = require('../utils/departments');
const { signMany } = require('../utils/storage');
const { announce } = require('../utils/live');
const { tell } = require('../utils/notify');

const LINK_DAYS = 90;
const WEEK_MS = 7 * 24 * 60 * 60 * 1000;
const FIELDS = 'id, task_id, token, customer, title, message, photo_ids, created_at, expires_at, turned_off_at, opened_at, answer, answer_note, answered_at, settled_at';
const NOT_WORKING = 'This page is no longer available. Ask the company to send it again.';
const LIMITS = { customer: 80, title: 120, message: 300, note: 500 };

const text = (value) => (typeof value === 'string' ? value.trim() : '');
const nameOf = (person) => person?.name || person?.username || null;

const failed = (res, what, message, error) => {
  console.error(`${what} error:`, error.message);
  res.status(500).json({ success: false, message });
};

/** The task, for someone who may approve this person's work. */
const reviewedTask = async (req, res) => {
  const task = await findInCompany('tasks', req.params.taskId, req.company.id);
  if (task && (isManager(req) || manages(req, task.assigned_to))) return task;
  res.status(404).json({ success: false, message: 'Task not found.' });
  return null;
};

const currentReceipt = async (taskId) => {
  const { data, error } = await supabaseAdmin.from('receipts').select(FIELDS).eq('task_id', taskId).is('turned_off_at', null).maybeSingle();
  if (error) throw error;
  return data;
};

const turnOff = async (taskId) => {
  const { error } = await supabaseAdmin.from('receipts')
    .update({ turned_off_at: new Date().toISOString() }).eq('task_id', taskId).is('turned_off_at', null);
  if (error) throw error;
};

// ---- The company's side

// GET /tasks/:taskId/receipt
exports.getReceipt = async (req, res) => {
  try {
    const task = await reviewedTask(req, res);
    if (!task) return;
    res.status(200).json({ success: true, receipt: await currentReceipt(task.id) });
  } catch (error) {
    failed(res, 'Get receipt', 'Could not load what the customer got.', error);
  }
};

// POST /tasks/:taskId/receipt   { customer, title, message, photoIds }   Replaces the page the task had.
exports.makeReceipt = async (req, res) => {
  try {
    const customer = text(req.body.customer);
    const title = text(req.body.title);
    const message = text(req.body.message);
    const { photoIds = [] } = req.body;
    if (!customer) return res.status(400).json({ success: false, message: "Write the customer's name." });
    if (!title) return res.status(400).json({ success: false, message: 'Write what was done.' });
    const long = Object.entries({ customer, title, message }).find(([key, value]) => value.length > LIMITS[key]);
    if (long) return res.status(400).json({ success: false, message: `That is too long. Use up to ${LIMITS[long[0]]} characters.` });
    if (!Array.isArray(photoIds)) return res.status(400).json({ success: false, message: 'Choose the photos again.' });

    const task = await reviewedTask(req, res);
    if (!task) return;
    if (task.status !== 'COMPLETED') return res.status(409).json({ success: false, message: 'Approve the work first.' });

    const [{ data: photos, error: photoError }, { data: people, error: peopleError }] = await Promise.all([
      supabaseAdmin.from('task_photos').select('id').eq('task_id', task.id),
      supabaseAdmin.from('profiles').select('id, name, username').in('id', [task.assigned_to, req.user.id].filter(Boolean)),
    ]);
    if (photoError || peopleError) throw photoError || peopleError;
    if (!photoIds.every((id) => photos.some((p) => p.id === id))) {
      return res.status(400).json({ success: false, message: 'Choose the photos again.' });
    }

    await turnOff(task.id);
    const now = Date.now();
    const person = (id) => nameOf(people.find((p) => p.id === id));
    const { data: receipt, error } = await supabaseAdmin.from('receipts').insert({
      company_id: req.company.id,
      task_id: task.id,
      token: crypto.randomBytes(18).toString('base64url'),
      customer,
      title,
      message: message || null,
      photo_ids: [...new Set(photoIds)],
      done_by: person(task.assigned_to),
      checked_by: task.assigned_to === req.user.id ? null : person(req.user.id),
      sent_by: req.user.id,
      expires_at: new Date(now + LINK_DAYS * 24 * 60 * 60 * 1000).toISOString(),
    }).select(FIELDS).single();
    if (error) throw error;
    res.status(201).json({ success: true, receipt });
  } catch (error) {
    failed(res, 'Make receipt', 'Could not make the page. Please try again.', error);
  }
};

// DELETE /tasks/:taskId/receipt
exports.turnOffReceipt = async (req, res) => {
  try {
    const task = await reviewedTask(req, res);
    if (!task) return;
    await turnOff(task.id);
    res.status(200).json({ success: true, message: 'The page is off.' });
  } catch (error) {
    failed(res, 'Turn off receipt', 'Could not turn off the page. Please try again.', error);
  }
};

// POST /tasks/:taskId/receipt/settle   { giveBack }   Deals with "Something is wrong".
exports.settle = async (req, res) => {
  try {
    const { giveBack } = req.body;
    if (typeof giveBack !== 'boolean') return res.status(400).json({ success: false, message: 'Choose what to do.' });
    const task = await reviewedTask(req, res);
    if (!task) return;

    const { data: receipt, error } = await supabaseAdmin.from('receipts')
      .update({ settled_at: new Date().toISOString(), settled_by: req.user.id })
      .eq('task_id', task.id).eq('answer', 'WRONG').is('settled_at', null).is('turned_off_at', null)
      .select('id, customer, answer_note').maybeSingle();
    if (error) throw error;
    if (!receipt) return res.status(409).json({ success: false, message: 'Someone has already dealt with this.' });

    if (giveBack && task.status === 'COMPLETED') {
      // REJECTED: a new photo is needed before it can be sent again, and the person sees why on their Home.
      const { error: taskError } = await supabaseAdmin.from('tasks')
        .update({ status: 'IN_PROGRESS', verification_status: 'REJECTED', updated_at: new Date().toISOString() })
        .eq('id', task.id).eq('company_id', req.company.id);
      if (taskError) {
        await supabaseAdmin.from('receipts').update({ settled_at: null, settled_by: null }).eq('id', receipt.id);
        throw taskError;
      }
      // The reason stands on the task, as for work a manager sends back, and in its notes.
      const reason = `${receipt.customer} says: ${receipt.answer_note}`;
      const [{ error: reasonError }, { error: commentError }] = await Promise.all([
        supabaseAdmin.from('task_rejections').insert({ task_id: task.id, rejected_by: req.user.id, reason }),
        supabaseAdmin.from('task_comments').insert({ task_id: task.id, user_id: req.user.id, content: reason }),
      ]);
      if (reasonError || commentError) console.error('Settle reason error:', (reasonError || commentError).message);
      await tell(req.io, [task.assigned_to === req.user.id ? null : task.assigned_to], {
        company_id: req.company.id,
        title: `${receipt.customer} says something is wrong`,
        message: `${receipt.customer} says something is wrong with '${task.title}': ${receipt.answer_note}`,
        type: 'TASK_REVIEW',
        link: '/dashboard',
        urgency: 'high',
      }, { related_entity_id: task.id, entity_type: 'TASK', meta: { who: receipt.customer } });
    }
    res.status(200).json({ success: true, message: giveBack ? 'The task is open again.' : 'Marked as solved.' });
  } catch (error) {
    failed(res, 'Settle receipt', 'Could not save that. Please try again.', error);
  }
};

// GET /tasks/receipts   For Home: customers who need someone, and who was happy this week.
exports.getAnswers = async (req, res) => {
  try {
    const week = new Date(Date.now() - WEEK_MS).toISOString();
    const { data, error } = await supabaseAdmin.from('receipts')
      .select('id, task_id, customer, title, answer, answer_note, answered_at, settled_at, task:tasks!inner(id, title, status, assigned_to)')
      .eq('company_id', req.company.id).not('answer', 'is', null).is('turned_off_at', null)
      .or(`answered_at.gte.${week},and(answer.eq.WRONG,settled_at.is.null)`)
      .order('answered_at', { ascending: false }).limit(100);
    if (error) throw error;
    const mine = data.filter((r) => isManager(req) || manages(req, r.task.assigned_to));
    const { data: people, error: peopleError } = await supabaseAdmin.from('profiles')
      .select('id, name, username').in('id', [...new Set(mine.map((r) => r.task.assigned_to).filter(Boolean))]);
    if (peopleError) throw peopleError;
    const rows = mine.map(({ task, ...r }) => ({ ...r, task: task.title, person: nameOf(people.find((p) => p.id === task.assigned_to)) }));
    res.status(200).json({
      success: true,
      wrong: rows.filter((r) => r.answer === 'WRONG' && !r.settled_at),
      good: rows.filter((r) => r.answer === 'GOOD' && r.answered_at >= week),
    });
  } catch (error) {
    failed(res, 'Get customer answers', 'Could not load what customers said.', error);
  }
};

// ---- The customer's side, without an account

const workingReceipt = async (token) => {
  if (typeof token !== 'string' || !/^[\w-]{24,64}$/.test(token)) return null;
  const { data, error } = await supabaseAdmin.from('receipts')
    .select(`${FIELDS}, company_id, sent_by, done_by, checked_by, companies(name, logo, status), task:tasks(title, assigned_to)`).eq('token', token).maybeSingle();
  if (error) throw error;
  return data && !data.turned_off_at && new Date(data.expires_at) > new Date() && isOpen(data.companies) ? data : null;
};

// GET /api/receipts/:token   `?preview=1`: the company is looking, not the customer.
exports.openReceipt = async (req, res) => {
  try {
    const receipt = await workingReceipt(req.params.token);
    if (!receipt) return res.status(404).json({ success: false, message: NOT_WORKING });
    const { data: photos, error } = receipt.photo_ids.length
      ? await supabaseAdmin.from('task_photos').select('id, kind, path, taken_at, time_known').in('id', receipt.photo_ids).order('taken_at')
      : { data: [] };
    if (error) throw error;
    const urls = await signMany(photos.map((p) => p.path));
    if (!receipt.opened_at && !req.query.preview) {
      const { error: openError } = await supabaseAdmin.from('receipts').update({ opened_at: new Date().toISOString() }).eq('id', receipt.id).is('opened_at', null);
      if (openError) console.error('Open receipt error:', openError.message);
      else announce(req.io, receipt.company_id, 'tasks');
    }
    res.status(200).json({
      success: true,
      receipt: {
        company: { name: receipt.companies.name, logo: receipt.companies.logo },
        customer: receipt.customer,
        title: receipt.title,
        message: receipt.message,
        date: receipt.created_at,
        done_by: receipt.done_by,
        checked_by: receipt.checked_by,
        answer: receipt.answer,
        photos: photos.map((p) => ({ id: p.id, kind: p.kind, taken_at: p.time_known ? p.taken_at : null, url: urls[p.path] ?? null })).filter((p) => p.url),
      },
    });
  } catch (error) {
    failed(res, 'Open receipt', 'Could not open this page. Please try again.', error);
  }
};

// POST /api/receipts/:token   { answer: 'GOOD' | 'WRONG', note }   Once.
exports.answerReceipt = async (req, res) => {
  try {
    const { answer } = req.body;
    const note = text(req.body.note);
    if (!['GOOD', 'WRONG'].includes(answer)) return res.status(400).json({ success: false, message: 'Choose an answer.' });
    if (answer === 'WRONG' && !note) return res.status(400).json({ success: false, message: 'Write what is wrong.' });
    if (note.length > LIMITS.note) return res.status(400).json({ success: false, message: `Use up to ${LIMITS.note} characters.` });
    const receipt = await workingReceipt(req.params.token);
    if (!receipt) return res.status(404).json({ success: false, message: NOT_WORKING });

    const now = new Date().toISOString();
    // Only the first answer counts, also when two arrive together.
    const { data: saved, error } = await supabaseAdmin.from('receipts')
      .update({ answer, answer_note: note || null, answered_at: now }).eq('id', receipt.id).is('answer', null).select('id');
    if (error) throw error;
    if (!saved.length) return res.status(409).json({ success: false, message: 'You have already answered. Thank you.' });

    const { data: owners } = answer === 'WRONG'
      ? await supabaseAdmin.from('company_members').select('user_id').eq('company_id', receipt.company_id).eq('status', 'ACTIVE').eq('role', 'OWNER')
      : { data: [] };
    const good = answer === 'GOOD';
    await tell(req.io, [receipt.sent_by, ...(good ? [receipt.task?.assigned_to] : (owners || []).map((o) => o.user_id))], {
      company_id: receipt.company_id,
      title: good ? `${receipt.customer} is happy` : `${receipt.customer} says something is wrong`,
      message: good ? `${receipt.customer} is happy with '${receipt.title}'.` : `${receipt.customer} says something is wrong with '${receipt.title}': ${note}`,
      type: good ? 'CUSTOMER_GOOD' : 'CUSTOMER_WRONG',
      link: '/dashboard',
      urgency: good ? 'normal' : 'high',
    }, { related_entity_id: receipt.task_id, entity_type: 'TASK', meta: { who: receipt.customer } });
    announce(req.io, receipt.company_id, 'tasks');
    res.status(200).json({ success: true, answer });
  } catch (error) {
    failed(res, 'Answer receipt', 'Could not send your answer. Please try again.', error);
  }
};
