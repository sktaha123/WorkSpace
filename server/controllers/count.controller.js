// The daily count: who made or did how many of what (docs/daily-count.md). It is what people paid by number are paid
// from, so what somebody writes about themself counts only after someone else checked it. It shows no amounts.
const { supabaseAdmin } = require('../config/supabase');
const { clock, addDays } = require('../utils/clock');
const { isUuid, isDay } = require('../utils/input');
const { tell } = require('../utils/notify');
const { COUNTED, isPaidOn, loadPeople } = require('../utils/pay');
const { lastDay } = require('../utils/pay-math');
const { can, canFor, decidersFor, visibleIds } = require('../utils/permissions');
const { allRows } = require('../utils/rows');

const KEY = 'COUNTS_CHECK';
const DAYS_BACK = 31; // how late something can still be written down
const MONTHS_BACK = 24;
const MOST_LINES = 30;
const MOST_CHECKED = 500;
const MOST = 1000000;
const COLUMNS = 'id, item_id, user_id, day, qty, said, checked, added_by';
const PAID = 'That month is paid already, so it stays as it is.';

const refuse = (res, code, message) => res.status(code).json({ success: false, message });
const failed = (res, error, message) => {
  console.error('Daily count error:', error.message);
  refuse(res, 500, message);
};
const run = async (query) => {
  const { data, error } = await query;
  if (error) throw error;
  return data;
};
/** A number as sent, to two decimals, or null. */
const qtyOf = (sent, least) => {
  const number = typeof sent === 'string' && sent.trim() ? Number(sent) : sent;
  if (typeof number !== 'number' || !Number.isFinite(number)) return null;
  const qty = Math.round(number * 100) / 100;
  return qty >= least && qty <= MOST ? qty : null;
};
exports.qtyOf = qtyOf;
const countOut = ({ added_by: _by, ...c }) => ({ ...c, qty: Number(c.qty), said: c.said === null ? null : Number(c.said) });

/** What people are paid for by number, now or lately: { all, own }, sets of items. `own`: what this person is. */
const paidItems = async (companyId, userId, role) => {
  const rules = await allRows(() => supabaseAdmin.from('pay_rules').select('id, item_id, user_id').eq('company_id', companyId).in('kind', COUNTED)
    .or(`ends_on.is.null,ends_on.gte.${addDays(clock().today, -DAYS_BACK)}`).order('id'));
  const own = rules.filter((r) => (r.user_id ? r.user_id === userId : role !== 'OWNER'));
  return { all: new Set(rules.map((r) => r.item_id)), own: new Set(own.map((r) => r.item_id)) };
};
const one = async (companyId, id) => (isUuid(id) ? run(supabaseAdmin.from('work_counts').select(COLUMNS).eq('company_id', companyId).eq('id', id).maybeSingle()) : null);

/** What somebody wrote about themself is not removed by others: they set it to 0, which stays to be seen. */
const mayRemove = (req, c) => (c.user_id === req.user.id ? !c.checked || canFor(req, KEY, c.user_id) : canFor(req, KEY, c.user_id) && c.added_by !== c.user_id);

// GET /counts?month=2026-12   { items, own, people, counts }. Their own, and those of the people they check.
exports.getCounts = async (req, res) => {
  try {
    const { today } = clock();
    const start = req.query.month === undefined ? `${today.slice(0, 7)}-01` : `${req.query.month}-01`;
    if (!isDay(start) || start > today || start < addDays(today, -MONTHS_BACK * 31)) return refuse(res, 400, 'Choose a month.');
    const ids = visibleIds(req, KEY);
    const [items, paid, people, counts] = await Promise.all([
      run(supabaseAdmin.from('pay_items').select('id, name').eq('company_id', req.company.id).order('name')),
      paidItems(req.company.id, req.user.id, req.membership?.role),
      loadPeople(req.company.id),
      allRows(() => {
        const query = supabaseAdmin.from('work_counts').select(COLUMNS).eq('company_id', req.company.id).gte('day', start).lte('day', lastDay(start))
          .order('day', { ascending: false }).order('created_at', { ascending: false }).order('id');
        return ids ? query.in('user_id', ids) : query;
      }),
    ]);
    const others = people.filter((p) => p.active && p.user_id !== req.user.id && canFor(req, KEY, p.user_id));
    const seen = new Set([...counts.map((c) => c.user_id), ...others.map((p) => p.user_id)]);
    const used = new Set(counts.map((c) => c.item_id));
    res.status(200).json({
      success: true, month: start.slice(0, 7), earliest: addDays(today, -DAYS_BACK),
      items: items.filter((i) => used.has(i.id) || (others.length || can(req, KEY) ? paid.all : paid.own).has(i.id)),
      own: [...paid.own], choices: [...(others.length || can(req, KEY) ? paid.all : paid.own)],
      people: people.filter((p) => seen.has(p.user_id)).map((p) => ({ user_id: p.user_id, name: p.name, avatar_url: p.avatar_url })), writes_for: others.map((p) => p.user_id),
      counts: counts.map((c) => ({ ...countOut(c), can_check: canFor(req, KEY, c.user_id), can_remove: mayRemove(req, c) })),
    });
  } catch (error) { failed(res, error, 'The daily count did not load.'); }
};

// POST /counts   { userId, day, lines: [{ itemId, qty }] }
exports.addCounts = async (req, res) => {
  try {
    const { day, lines } = req.body;
    const userId = req.body.userId || req.user.id;
    const { today } = clock();
    if (!isUuid(userId)) return refuse(res, 400, 'Choose a person.');
    if (!isDay(day) || day > today || day < addDays(today, -DAYS_BACK)) return refuse(res, 400, `Choose today or one of the ${DAYS_BACK} days before.`);
    if (!Array.isArray(lines) || !lines.length || lines.length > MOST_LINES) return refuse(res, 400, 'Write how many.');
    const read = lines.map((l) => ({ item_id: l?.itemId, qty: qtyOf(l?.qty, 0.01) }));
    if (read.some((l) => !isUuid(l.item_id))) return refuse(res, 400, 'Choose what was made.');
    if (read.some((l) => l.qty === null)) return refuse(res, 400, 'Write how many as a number above 0.');
    const checked = canFor(req, KEY, userId);
    if (!checked && userId !== req.user.id) return refuse(res, 403, 'You cannot write this down for that person.');
    const [person, paid] = await Promise.all([
      run(supabaseAdmin.from('company_members').select('user_id').eq('company_id', req.company.id).eq('user_id', userId).eq('status', 'ACTIVE').maybeSingle()),
      paidItems(req.company.id, req.user.id, req.membership?.role),
    ]);
    if (!person) return refuse(res, 400, 'That person is not in the company.');
    const allowed = checked ? paid.all : paid.own;
    if (read.some((l) => !allowed.has(l.item_id))) return refuse(res, 400, 'This is not on the list.');
    if (await isPaidOn(req.company.id, userId, day)) return refuse(res, 409, 'That month is paid already. Write it down on a later day.');
    // One message, not one for every number they add.
    const first = !checked && !(await run(supabaseAdmin.from('work_counts').select('id').eq('company_id', req.company.id).eq('user_id', userId).eq('checked', false).limit(1))).length;
    await run(supabaseAdmin.from('work_counts').insert(read.map((l) => ({ ...l, company_id: req.company.id, user_id: userId, day, checked, checked_by: checked ? req.user.id : null, added_by: req.user.id }))));
    if (first) {
      await tell(req.io, await decidersFor(req.company, KEY, userId), {
        company_id: req.company.id, title: 'Daily count', message: `${req.user.name || 'Someone'} wrote down what they made. Check the numbers.`, type: 'COUNT_CHECK', link: '/counts',
      }, { actor_id: req.user.id });
    }
    res.status(201).json({ success: true, checked });
  } catch (error) { failed(res, error, 'Could not save it.'); }
};

// POST /counts/check   { counts: [{ id, qty }] }. Right as they were on the screen.
exports.checkCounts = async (req, res) => {
  try {
    const sent = req.body.counts;
    if (!Array.isArray(sent) || !sent.length || sent.length > MOST_CHECKED || !sent.every((c) => isUuid(c?.id))) return refuse(res, 400, 'Choose what you checked.');
    const ids = sent.map((c) => c.id);
    const shown = new Map(sent.map((c) => [c.id, Number(c.qty)]));
    const found = [];
    for (let i = 0; i < ids.length; i += 100) found.push(...await run(supabaseAdmin.from('work_counts').select(COLUMNS).eq('company_id', req.company.id).eq('checked', false).in('id', ids.slice(i, i + 100))));
    if (found.some((c) => !canFor(req, KEY, c.user_id))) return refuse(res, 403, 'You cannot check the numbers of this person.');
    if (found.some((c) => shown.get(c.id) !== Number(c.qty))) return refuse(res, 409, 'A number changed a moment ago. Look at it again first.');
    const months = [...new Map(found.map((c) => [`${c.user_id} ${c.day.slice(0, 7)}`, c])).values()];
    for (const c of months) if (await isPaidOn(req.company.id, c.user_id, c.day)) return refuse(res, 409, PAID);
    for (let i = 0; i < found.length; i += 100) {
      await run(supabaseAdmin.from('work_counts').update({ checked: true, checked_by: req.user.id }).eq('company_id', req.company.id).eq('checked', false).in('id', found.slice(i, i + 100).map((c) => c.id)));
    }
    res.status(200).json({ success: true, checked: found.length });
  } catch (error) { failed(res, error, 'Could not save it.'); }
};

// PATCH /counts/:countId   { qty }. By whoever checks it, or by themself until then. 0: none of it counts.
exports.changeCount = async (req, res) => {
  try {
    const count = await one(req.company.id, req.params.countId);
    const checks = count && canFor(req, KEY, count.user_id);
    const own = count && count.user_id === req.user.id && !count.checked;
    if (!count || !(checks || count.user_id === req.user.id)) return refuse(res, 404, 'This is no longer there.');
    if (!checks && !own) return refuse(res, 403, 'It is checked already. Ask whoever checked it to change it.');
    const qty = qtyOf(req.body.qty, checks ? 0 : 0.01);
    if (qty === null) return refuse(res, 400, 'Write how many as a number.');
    if (await isPaidOn(req.company.id, count.user_id, count.day)) return refuse(res, 409, PAID);
    const wrote = count.said ?? count.qty; // what they wrote themself stays to be seen
    const said = checks && count.added_by === count.user_id && count.user_id !== req.user.id && Number(wrote) !== qty ? wrote : null;
    // Only as it was read: a number they changed meanwhile is looked at again.
    const saved = await run(supabaseAdmin.from('work_counts').update(checks ? { qty, said, checked: true, checked_by: req.user.id } : { qty })
      .eq('id', count.id).eq('company_id', req.company.id).eq('checked', count.checked).eq('qty', count.qty).select('id'));
    if (!saved.length) return refuse(res, 409, 'The number changed a moment ago. Look at it again first.');
    if (said !== null && Number(count.qty) !== qty) {
      await tell(req.io, [count.user_id], {
        company_id: req.company.id, title: 'Daily count', message: `${req.user.name || 'Someone'} changed your number from ${Number(count.qty)} to ${qty}.`, type: 'COUNT_CHANGED', link: '/counts',
      }, { actor_id: req.user.id });
    }
    res.status(200).json({ success: true });
  } catch (error) { failed(res, error, 'Could not save it.'); }
};

// DELETE /counts/:countId
exports.removeCount = async (req, res) => {
  try {
    const count = await one(req.company.id, req.params.countId);
    const checks = count && canFor(req, KEY, count.user_id);
    if (!count || !(checks || count.user_id === req.user.id)) return refuse(res, 404, 'This is no longer there.');
    if (!checks && count.checked) return refuse(res, 403, 'It is checked already. Ask whoever checked it to change it.');
    if (!mayRemove(req, count)) return refuse(res, 409, 'They wrote this themself. Change it to 0 instead.');
    if (await isPaidOn(req.company.id, count.user_id, count.day)) return refuse(res, 409, PAID);
    await run(supabaseAdmin.from('work_counts').delete().eq('id', count.id).eq('company_id', req.company.id));
    res.status(200).json({ success: true });
  } catch (error) { failed(res, error, 'Could not remove it.'); }
};
