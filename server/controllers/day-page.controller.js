// One customer's day for the company, and the page about it that the customer gets (docs/site-diary.md).
const crypto = require('crypto');
const { supabaseAdmin } = require('../config/supabase');
const { isOpen } = require('../config/closing');
const { can } = require('../utils/permissions');
const { clock, addDays } = require('../utils/clock');
const { isDay, isUuid } = require('../utils/input');
const { signMany } = require('../utils/storage');
const { announce } = require('../utils/live');
const { LOOK_BACK_DAYS } = require('../utils/day-summary');
const { customerDay, keyOf } = require('../utils/site-diary');

const LINK_DAYS = 90;
const MAX_MESSAGE = 300;
const FIELDS = 'id, token, day, customer, message, work, created_at, expires_at, opened_at';
const NOT_WORKING = 'This page is no longer available. Ask the company to send it again.';

const refuse = (res, code, message) => res.status(code).json({ success: false, message });
const failed = (res, what, message, error) => {
  console.error(`${what} error:`, error.message);
  refuse(res, 500, message);
};

/** The day and the customer that were asked for, after checking who asks. */
const asked = (req, res, { day, customer }) => {
  const { today } = clock();
  if (!can(req, 'CUSTOMERS_SEND')) refuse(res, 403, 'Permission denied.');
  else if (!isDay(day) || day > today || day < addDays(today, -LOOK_BACK_DAYS)) refuse(res, 400, `Choose one of the last ${LOOK_BACK_DAYS} days.`);
  else if (typeof customer !== 'string' || !customer.trim() || customer.length > 80) refuse(res, 400, 'Choose a customer.');
  else return { day, customer: customer.trim() };
  return null;
};

const currentPage = async (companyId, day, customer) => {
  const { data, error } = await supabaseAdmin.from('day_pages').select(FIELDS).eq('company_id', companyId).eq('day', day).is('turned_off_at', null);
  if (error) throw error;
  return data.find((p) => keyOf(p.customer) === keyOf(customer)) || null;
};

const turnOff = async (companyId, id) => {
  const { data, error } = await supabaseAdmin.from('day_pages').update({ turned_off_at: new Date().toISOString() })
    .eq('company_id', companyId).eq('id', id).is('turned_off_at', null).select('id');
  if (error) throw error;
  return data.length > 0;
};

/** To send the page straight to them. Without it the page is still there to share. */
const phoneOf = async (taskId) => {
  const { data, error } = await supabaseAdmin.from('tasks').select('contact:customers(phone)').eq('id', taskId).maybeSingle();
  if (error) console.error('Customer phone:', error.message);
  return data?.contact?.phone || null;
};

// GET /dashboard/day/customer?day=&customer=
exports.getCustomerDay = async (req, res) => {
  try {
    const want = asked(req, res, req.query);
    if (!want) return;
    const diary = await customerDay(req.company.id, want.day, want.customer);
    const page = await currentPage(req.company.id, want.day, diary?.customer || want.customer);
    const phone = diary ? await phoneOf(diary.tasks[0].id) : null;
    res.status(200).json({ success: true, today: clock().today, diary: diary && { ...diary, phone }, page });
  } catch (error) {
    failed(res, 'Get customer day', 'Could not load this day.', error);
  }
};

// POST /dashboard/day/customer   { day, customer, message, work: [{ task, photos }] }   Replaces the page of that day.
exports.makeDayPage = async (req, res) => {
  try {
    const want = asked(req, res, req.body);
    if (!want) return;
    const message = typeof req.body.message === 'string' ? req.body.message.trim() : '';
    if (message.length > MAX_MESSAGE) return refuse(res, 400, `That is too long. Use up to ${MAX_MESSAGE} characters.`);
    const chosen = req.body.work;
    if (!Array.isArray(chosen) || !chosen.length) return refuse(res, 400, 'Choose what the customer sees.');
    if (chosen.length > 100) return refuse(res, 400, 'That is too much for one page.');

    const diary = await customerDay(req.company.id, want.day, want.customer);
    // Only approved work, with its own photos.
    const work = chosen.map((item) => {
      const task = diary?.tasks.find((t) => t.id === item?.task && t.state === 'DONE');
      const photos = [...new Set(Array.isArray(item?.photos) ? item.photos : [])];
      return task && photos.every((id) => task.photos.some((p) => p.id === id))
        ? { task: task.id, title: task.title, by: task.person?.name || null, photos } : null;
    });
    if (work.includes(null) || new Set(work.map((w) => w.task)).size !== work.length) {
      return refuse(res, 409, 'This work has changed. Open the page again and choose once more.');
    }

    const before = await currentPage(req.company.id, want.day, diary.customer);
    if (before) await turnOff(req.company.id, before.id);
    const { data: page, error } = await supabaseAdmin.from('day_pages').insert({
      company_id: req.company.id,
      token: crypto.randomBytes(18).toString('base64url'),
      day: want.day,
      customer: diary.customer,
      message: message || null,
      work,
      task_ids: work.map((w) => w.task),
      sent_by: req.user.id,
      expires_at: new Date(Date.now() + LINK_DAYS * 24 * 60 * 60 * 1000).toISOString(),
    }).select(FIELDS).single();
    if (error) throw error;
    res.status(201).json({ success: true, page });
  } catch (error) {
    failed(res, 'Make day page', 'Could not make the page. Please try again.', error);
  }
};

// DELETE /dashboard/day/pages/:pageId
exports.turnOffDayPage = async (req, res) => {
  try {
    if (!can(req, 'CUSTOMERS_SEND')) return refuse(res, 403, 'Permission denied.');
    if (!isUuid(req.params.pageId) || !(await turnOff(req.company.id, req.params.pageId))) return refuse(res, 404, 'This page is already off.');
    res.status(200).json({ success: true, message: 'The page is off.' });
  } catch (error) {
    failed(res, 'Turn off day page', 'Could not turn off the page. Please try again.', error);
  }
};

// GET /api/day-pages/:token   Without an account. `?preview=1`: the company is looking, not the customer.
exports.openDayPage = async (req, res) => {
  try {
    const { token } = req.params;
    if (!/^[\w-]{24,64}$/.test(token)) return refuse(res, 404, NOT_WORKING);
    const { data: page, error } = await supabaseAdmin.from('day_pages')
      .select(`${FIELDS}, company_id, turned_off_at, companies(name, logo, status)`).eq('token', token).maybeSingle();
    if (error) throw error;
    if (!page || page.turned_off_at || new Date(page.expires_at) <= new Date() || !isOpen(page.companies)) return refuse(res, 404, NOT_WORKING);

    const ids = page.work.flatMap((w) => w.photos);
    const { data: photos, error: photoError } = ids.length
      ? await supabaseAdmin.from('task_photos').select('id, kind, path, taken_at, time_known').in('id', ids).order('taken_at') : { data: [] };
    if (photoError) throw photoError;
    const urls = await signMany(photos.map((p) => p.path));
    if (!page.opened_at && !req.query.preview) {
      const { error: openError } = await supabaseAdmin.from('day_pages').update({ opened_at: new Date().toISOString() }).eq('id', page.id).is('opened_at', null);
      if (openError) console.error('Open day page error:', openError.message);
      else announce(req.io, page.company_id, 'tasks');
    }
    res.status(200).json({
      success: true,
      page: {
        company: { name: page.companies.name, logo: page.companies.logo },
        customer: page.customer,
        day: page.day,
        message: page.message,
        work: page.work.map((w) => ({
          title: w.title,
          by: w.by,
          photos: photos.filter((p) => w.photos.includes(p.id) && urls[p.path])
            .map((p) => ({ id: p.id, kind: p.kind, taken_at: p.time_known ? p.taken_at : null, url: urls[p.path] })),
        })),
      },
    });
  } catch (error) {
    failed(res, 'Open day page', 'Could not open this page. Please try again.', error);
  }
};
