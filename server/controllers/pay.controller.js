// Pay and bonuses (docs/pay.md). Only an owner sees everyone's, and each person their own. That is fixed, not a
// permission: no setting can open it to others. Nothing here is announced to open apps.
const { supabaseAdmin } = require('../config/supabase');
const { SPLIT_SOURCES } = require('../utils/goal-numbers');
const { clock, addDays } = require('../utils/clock');
const { isUuid, isDay } = require('../utils/input');
const { tell } = require('../utils/notify');
const { COUNTED, loadRules, loadPeople, loadFacts, loadMonth, lineOut, isPaidOn } = require('../utils/pay');
const { allRows } = require('../utils/rows');
const { payOf, sameThing, runsOn, lastDay, cents } = require('../utils/pay-math');

const KINDS = { MONTH: ['ALL'], DAY: ['ALL'], PERCENT: ['ALL', 'SERVICE', 'GOAL'], TASK: ['ALL', 'SERVICE'], GOAL: ['GOAL'],
  PIECE: ['ALL'], OVER: ['ALL'], TARGET: ['ALL'], OFFDAY: ['ALL'], FULL: ['ALL'], ALLOWANCE: ['ALL'], ON_TIME: ['ALL'], HAPPY: ['ALL'] };
const PERS = ['DAY', 'MONTH'];
const MOST_LINES = 30; // pieces with their prices, in one go
const MOST_NUMBER = 1000000;
const MAX = 1000000000;
const MOST_RULES = 300;
const MONTHS_BACK = 24;
const TAKEN = '23505';

const refuse = (res, code, message) => res.status(code).json({ success: false, message });
const failed = (res, error, message) => {
  console.error('Pay error:', error.message);
  refuse(res, 500, message);
};
const run = async (query) => {
  const { data, error } = await query;
  if (error) throw error;
  return data;
};
const words = (value) => (typeof value === 'string' ? value.trim().replace(/\s+/g, ' ') : '');
const numberOf = (value) => {
  const number = typeof value === 'string' && value.trim() ? Number(value) : value;
  return typeof number === 'number' && Number.isFinite(number) ? cents(number) : null;
};
const firstOf = (day) => `${day.slice(0, 7)}-01`;

/** '2026-12' as { start, end }, or null. Without one, this month. */
const readMonth = (sent, today = clock().today) => {
  const start = sent === undefined ? firstOf(today) : `${sent}-01`;
  if (!isDay(start) || start > today) return null;
  const back = new Date(`${firstOf(today)}T00:00:00Z`);
  back.setUTCMonth(back.getUTCMonth() - MONTHS_BACK);
  return start < back.toISOString().slice(0, 10) ? null : { start, end: lastDay(start) };
};

/** The day something counts from: this month at the earliest, so that months before stay as they were. */
const readFrom = (sent, today = clock().today) => {
  const day = sent === undefined ? today : sent;
  if (!isDay(day)) return { error: 'Choose the day it starts.' };
  if (day < firstOf(today)) return { error: 'It can start this month or later. Months before stay as they were.' };
  if (day > addDays(today, 366)) return { error: 'Choose a day in the next year.' };
  return { day };
};

const readAmount = (kind, sent) => {
  const value = numberOf(sent);
  if (value === null || value <= 0 || value > MAX) return { error: kind === 'PERCENT' ? 'Write the percent as a number.' : 'Write the amount as a number.' };
  if (kind === 'PERCENT' && value > 100) return { error: 'The most is 100 percent.' };
  return { value };
};

/** From how many on. Of days there are 31 at most. */
const readOver = (kind, sent) => {
  const value = numberOf(sent);
  if (kind === 'FULL') return Number.isInteger(value) && value >= 1 && value <= 31 ? { value } : { error: 'Write a number of days from 1 to 31.' };
  return value !== null && value > 0 && value <= MOST_NUMBER ? { value } : { error: 'Write from how many on.' };
};

/** A new rule as sent: { value } or { error }. Whether what it names is theirs is asked in `checkRule`. */
const readRule = (body, today) => {
  const { kind } = body;
  if (!Object.hasOwn(KINDS, kind)) return { error: 'Choose what they are paid for.' };
  const about = body.about || KINDS[kind][0];
  if (!KINDS[kind].includes(about)) return { error: 'Choose what it counts.' };
  const amount = readAmount(kind, body.amount);
  if (amount.error) return amount;
  const from = readFrom(body.from, today);
  if (from.error) return from;
  const userId = body.userId || null;
  if (userId && !isUuid(userId)) return { error: 'Choose a person.' };
  if (about === 'SERVICE' && !isUuid(body.serviceId)) return { error: 'Choose a line of the price list.' };
  if (about === 'GOAL' && !isUuid(body.keyResultId)) return { error: 'Choose a goal.' };
  const word = (kind === 'TASK' && about === 'ALL') || kind === 'ALLOWANCE' ? words(body.taskWord) : '';
  if (word.length > 40) return { error: kind === 'ALLOWANCE' ? 'Use up to 40 letters for the name.' : 'Use up to 40 letters for the word.' };
  if (kind === 'ALLOWANCE' && !word) return { error: 'Write what the allowance is for.' };
  const item = COUNTED.includes(kind) ? words(body.item) : null;
  if (item === '') return { error: 'Write what they make or do.' };
  if (item?.length > 60) return { error: 'Use up to 60 letters for what they make.' };
  const over = ['OVER', 'TARGET', 'FULL'].includes(kind) ? readOver(kind, body.over) : { value: null };
  if (over.error) return over;
  const per = kind === 'FULL' ? 'MONTH' : ['OVER', 'TARGET', 'ALLOWANCE'].includes(kind) ? body.per : null;
  if (per !== null && !PERS.includes(per)) return { error: 'Choose each day or each month.' };
  return { item, value: {
    over_count: over.value, per,
    user_id: userId, kind, about, amount: amount.value, starts_on: from.day, ends_on: null, task_word: word || null, own_part: kind === 'GOAL' && body.ownPart === true,
    service_id: about === 'SERVICE' ? body.serviceId : null, key_result_id: about === 'GOAL' ? body.keyResultId : null,
  } };
};
exports.readRule = readRule;

/** What the rule names must be this company's. */
const checkRule = async (companyId, rule) => {
  const [person, service, number] = await Promise.all([
    rule.user_id ? run(supabaseAdmin.from('company_members').select('user_id').eq('company_id', companyId).eq('user_id', rule.user_id).eq('status', 'ACTIVE').maybeSingle()) : true,
    rule.service_id ? run(supabaseAdmin.from('services').select('id').eq('company_id', companyId).eq('id', rule.service_id).maybeSingle()) : true,
    rule.key_result_id ? run(supabaseAdmin.from('key_results').select('id, source, aim, objective:objectives!inner(company_id)').eq('id', rule.key_result_id).eq('objective.company_id', companyId).maybeSingle()) : true,
  ]);
  if (!person) return 'That person is not in the company.';
  if (!service) return 'That is no longer on the price list.';
  if (!number) return 'That goal is no longer there.';
  if (rule.kind === 'PERCENT' && rule.about === 'GOAL' && number.source !== 'ENTRIES') return 'Choose a goal where people add amounts.';
  if (rule.own_part && !(SPLIT_SOURCES.includes(number.source) && number.aim === 'REACH')) return 'This goal cannot be split between people.';
  return null;
};

/** The things with these names, as name in small letters → id. `by`: whoever adds the ones that are not there yet. */
const itemsNamed = async (companyId, names, by = null) => {
  const load = async () => new Map((await run(supabaseAdmin.from('pay_items').select('id, name').eq('company_id', companyId))).map((i) => [i.name.toLowerCase(), i.id]));
  const there = await load();
  const missing = [...new Map(names.map((n) => [n.toLowerCase(), n])).entries()].filter(([key]) => !there.has(key)).map(([, name]) => name);
  if (!by || !missing.length) return there;
  const { error } = await supabaseAdmin.from('pay_items').insert(missing.map((name) => ({ company_id: companyId, name, created_by: by })));
  if (error && error.code !== TAKEN) throw error; // taken: somebody else added it a moment ago
  return load();
};

const ruleById = async (companyId, id) => (isUuid(id) ? (await loadRules(companyId)).find((r) => r.id === id) : null);
const totals = (row) => ({ user_id: row.person.user_id, name: row.person.name, avatar_url: row.person.avatar_url, active: row.person.active, lines: row.lines.map(lineOut), total: row.total, paid: row.paid });

// GET /pay?month=2026-12   Everyone's month. Owner only (see the routes).
exports.getPay = async (req, res) => {
  try {
    const month = readMonth(req.query.month);
    if (!month) return refuse(res, 400, 'Choose a month.');
    const { today } = clock();
    const [rows, rules, unchecked] = await Promise.all([loadMonth(req.company.id, month), loadRules(req.company.id, today),
      allRows(() => supabaseAdmin.from('work_counts').select('id, user_id').eq('company_id', req.company.id).eq('checked', false).gte('day', month.start).lte('day', month.end).order('id'))]);
    // Numbers in the daily count that nobody checked yet are not in the pay: the owner should know before paying.
    const waiting = unchecked.reduce((all, c) => ({ ...all, [c.user_id]: (all[c.user_id] || 0) + 1 }), {});
    res.status(200).json({ success: true, month: month.start.slice(0, 7), over: today > month.end, people: rows.map(totals), rules, waiting });
  } catch (error) { failed(res, error, 'Pay did not load.'); }
};

// GET /pay/mine?month=2026-12   Their own month, and the rules it follows.
exports.getMine = async (req, res) => {
  try {
    const month = readMonth(req.query.month);
    if (!month) return refuse(res, 400, 'Choose a month.');
    const { today } = clock();
    const [[row], rules] = await Promise.all([loadMonth(req.company.id, month, { userId: req.user.id }), loadRules(req.company.id, today)]);
    const owner = req.membership?.role === 'OWNER';
    res.status(200).json({
      success: true, month: month.start.slice(0, 7), over: today > month.end, pay: row ? totals(row) : null,
      rules: rules.filter((r) => (r.user_id ? r.user_id === req.user.id : !owner)),
    });
  } catch (error) { failed(res, error, 'Your pay did not load.'); }
};

// GET /pay/goals   The goals a rule can be about: { id, title, source, aim, unit, target }
exports.getGoals = async (req, res) => {
  try {
    const goals = await run(supabaseAdmin.from('objectives').select('id, title, status, repeats, end_date, numbers:key_results(id, title, source, aim, unit, target_value, created_at)')
      .eq('company_id', req.company.id).order('created_at', { ascending: false }).limit(200));
    const { today } = clock();
    res.status(200).json({ success: true, goals: goals.filter((g) => g.numbers.length && (g.repeats || !g.end_date || g.end_date >= today)).flatMap((g) => g.numbers
      .sort((a, b) => (a.created_at < b.created_at ? -1 : 1))
      .map((n) => ({ id: n.id, title: g.numbers.length > 1 ? `${g.title}: ${n.title}` : g.title, source: n.source, aim: n.aim, unit: n.unit, target: Number(n.target_value), repeats: g.repeats, split: SPLIT_SOURCES.includes(n.source) && n.aim === 'REACH' }))) });
  } catch (error) { failed(res, error, 'The goals did not load.'); }
};

/** One rule, or for pieces a list of them with a price each: `lines` [{ item, amount }]. { list } or { error }. */
const readRules = (body, today) => {
  if (body.lines === undefined) { const one = readRule(body, today); return one.error ? one : { list: [one] }; }
  if (body.kind !== 'PIECE' || !Array.isArray(body.lines) || !body.lines.length) return { error: 'Write what they make, and the amount for each.' };
  if (body.lines.length > MOST_LINES) return { error: `Add up to ${MOST_LINES} at a time.` };
  const list = body.lines.map((line) => readRule({ ...body, item: line?.item, amount: line?.amount }, today));
  const wrong = list.find((one) => one.error);
  if (wrong) return wrong;
  if (new Set(list.map((one) => one.item.toLowerCase())).size < list.length) return { error: 'The same thing is there twice.' };
  return { list };
};
exports.readRules = readRules;

// GET /pay/items   What people are paid for by number, for the form
exports.getItems = async (req, res) => {
  try {
    res.status(200).json({ success: true, items: await run(supabaseAdmin.from('pay_items').select('id, name').eq('company_id', req.company.id).order('name')) });
  } catch (error) { failed(res, error, 'The list did not load.'); }
};

// POST /pay/rules   { userId, kind, amount, about, serviceId, keyResultId, taskWord, ownPart, item, over, per, from, lines }
exports.createRule = async (req, res) => {
  try {
    const { list, error } = readRules(req.body);
    if (error) return refuse(res, 400, error);
    const [{ value: first }] = list;
    const wrong = await checkRule(req.company.id, first);
    if (wrong) return refuse(res, 400, wrong);
    const there = await loadRules(req.company.id, first.starts_on);
    if (there.length + list.length > MOST_RULES) return refuse(res, 400, `Use up to ${MOST_RULES} rules.`);
    // Looked at before anything is added.
    const known = await itemsNamed(req.company.id, []);
    const taken = list.find(({ item, value }) => (!item || known.has(item.toLowerCase())) && there.some((r) => sameThing(r, { ...value, item_id: item && known.get(item.toLowerCase()) })));
    if (taken) return refuse(res, 409, taken.item ? `There is a rule for “${taken.item}” already. Change that one.` : 'There is a rule for this already. Change that one.');
    const named = list.filter((one) => one.item).map((one) => one.item);
    const ids = named.length ? await itemsNamed(req.company.id, named, req.user.id) : known;
    const added = await run(supabaseAdmin.from('pay_rules')
      .insert(list.map(({ item, value }) => ({ ...value, item_id: item ? ids.get(item.toLowerCase()) : null, company_id: req.company.id, created_by: req.user.id }))).select('id'));
    res.status(201).json({ success: true, rule: await ruleById(req.company.id, added[0].id) });
  } catch (error) { failed(res, error, 'Could not save the rule.'); }
};

// POST /pay/rules/try   The same: what it would have given in the last 30 days.
exports.tryRule = async (req, res) => {
  try {
    const { list, error } = readRules(req.body);
    if (error) return refuse(res, 400, error);
    const [{ value }] = list;
    if (runsOn(value)) return res.status(200).json({ success: true, people: null });
    const wrong = await checkRule(req.company.id, value);
    if (wrong) return refuse(res, 400, wrong);
    const { today } = clock();
    const period = { start: addDays(today, -29), end: today };
    const ids = await itemsNamed(req.company.id, []);
    const rules = list.map(({ item, value: one }, i) => ({ ...one, item_id: item ? ids.get(item.toLowerCase()) || 'none' : null, id: `new${i}`, starts_on: period.start }));
    const [people, facts] = await Promise.all([loadPeople(req.company.id), loadFacts(req.company.id, rules, period)]);
    res.status(200).json({ success: true, people: people.filter((p) => p.active).map((p) => ({ user_id: p.user_id, name: p.name, amount: payOf(rules, p, period, facts).total }))
      .filter((p) => p.amount).sort((a, b) => b.amount - a.amount) });
  } catch (error) { failed(res, error, 'Could not work that out.'); }
};

// PATCH /pay/rules/:ruleId   { amount, over, from }. What was earned before `from` stays as it was.
exports.updateRule = async (req, res) => {
  try {
    const rule = await ruleById(req.company.id, req.params.ruleId);
    if (!rule) return refuse(res, 404, 'This rule is no longer there.');
    const amount = readAmount(rule.kind, req.body.amount);
    if (amount.error) return refuse(res, 400, amount.error);
    const from = readFrom(req.body.from);
    if (from.error) return refuse(res, 400, from.error);
    if (rule.ends_on && rule.ends_on < from.day) return refuse(res, 409, 'This rule has ended by then.');
    const over = rule.over_count === null || req.body.over === undefined ? { value: rule.over_count } : readOver(rule.kind, req.body.over);
    if (over.error) return refuse(res, 400, over.error);
    const next = { ...rule, over_count: over.value };
    if (over.value !== rule.over_count && (await loadRules(req.company.id, from.day)).some((r) => r.id !== rule.id && sameThing(r, next))) return refuse(res, 409, 'There is a rule for this number already. Change that one.');
    const table = () => supabaseAdmin.from('pay_rules');
    if (from.day <= rule.starts_on) {
      await run(table().update({ amount: amount.value, over_count: over.value }).eq('id', rule.id).eq('company_id', req.company.id));
    } else {
      const { user_id, kind, about, service_id, key_result_id, task_word, own_part, item_id, over_count, per, ends_on } = next;
      // The new one first: should the second step fail, the newer of the two counts.
      await run(table().insert({ user_id, kind, about, service_id, key_result_id, task_word, own_part, item_id, over_count, per, ends_on, amount: amount.value, starts_on: from.day, company_id: req.company.id, created_by: req.user.id }));
      await run(table().update({ ends_on: addDays(from.day, -1) }).eq('id', rule.id).eq('company_id', req.company.id));
    }
    res.status(200).json({ success: true });
  } catch (error) { failed(res, error, 'Could not save the rule.'); }
};

// DELETE /pay/rules/:ruleId?from=   It no longer counts from that day on.
exports.endRule = async (req, res) => {
  try {
    const rule = await ruleById(req.company.id, req.params.ruleId);
    if (!rule) return refuse(res, 404, 'This rule is no longer there.');
    const from = readFrom(req.query.from);
    if (from.error) return refuse(res, 400, from.error);
    const one = (query) => query.eq('id', rule.id).eq('company_id', req.company.id);
    if (from.day <= rule.starts_on) await run(one(supabaseAdmin.from('pay_rules').delete()));
    else if (!rule.ends_on || rule.ends_on >= from.day) await run(one(supabaseAdmin.from('pay_rules').update({ ends_on: addDays(from.day, -1) })));
    res.status(200).json({ success: true });
  } catch (error) { failed(res, error, 'Could not stop the rule.'); }
};


// POST /pay/extras   { userId, day, amount, note }. Below zero: an advance or a deduction.
exports.addExtra = async (req, res) => {
  try {
    const { userId, day } = req.body;
    const amount = numberOf(req.body.amount);
    const note = words(req.body.note);
    if (!isUuid(userId)) return refuse(res, 400, 'Choose a person.');
    if (!amount || Math.abs(amount) > MAX) return refuse(res, 400, 'Write the amount as a number.');
    if (!note) return refuse(res, 400, 'Write what it is for.');
    if (note.length > 200) return refuse(res, 400, 'Use up to 200 letters.');
    if (!isDay(day) || !readMonth(day.slice(0, 7))) return refuse(res, 400, 'Choose a day in this month or before.');
    if (!(await run(supabaseAdmin.from('company_members').select('user_id').eq('company_id', req.company.id).eq('user_id', userId).maybeSingle()))) return refuse(res, 404, 'That person is not in the company.');
    if (await isPaidOn(req.company.id, userId, day)) return refuse(res, 409, 'That month is paid already. Add it to a later one.');
    await run(supabaseAdmin.from('pay_extras').insert({ company_id: req.company.id, user_id: userId, day, amount, note, created_by: req.user.id }));
    res.status(201).json({ success: true });
  } catch (error) { failed(res, error, 'Could not save it.'); }
};

// DELETE /pay/extras/:extraId
exports.removeExtra = async (req, res) => {
  try {
    const one = (query) => query.eq('id', req.params.extraId).eq('company_id', req.company.id);
    const extra = isUuid(req.params.extraId) && await run(one(supabaseAdmin.from('pay_extras').select('user_id, day')).maybeSingle());
    if (!extra) return refuse(res, 404, 'This is no longer there.');
    if (await isPaidOn(req.company.id, extra.user_id, extra.day)) return refuse(res, 409, 'That month is paid already, so it stays as it is.');
    await run(one(supabaseAdmin.from('pay_extras').delete()));
    res.status(200).json({ success: true });
  } catch (error) { failed(res, error, 'Could not remove it.'); }
};

// POST /pay/months   { userId, month, total }. Marks a month as paid and keeps it as it is now. The app moves no money.
exports.markPaid = async (req, res) => {
  try {
    const { userId } = req.body;
    const month = typeof req.body.month === 'string' ? readMonth(req.body.month) : null;
    if (!month || !isUuid(userId)) return refuse(res, 400, 'Choose a person and a month.');
    const [row] = await loadMonth(req.company.id, month, { userId });
    if (!row) return refuse(res, 404, 'That person is not in the company.');
    if (row.paid) return refuse(res, 409, 'This month is marked as paid already.');
    if (!row.lines.length) return refuse(res, 400, 'There is nothing to pay for this month.');
    if (numberOf(req.body.total) !== row.total) return refuse(res, 409, 'The amount changed a moment ago. Look at it again first.');
    const { error } = await supabaseAdmin.from('pay_months').insert({ company_id: req.company.id, user_id: userId, month: month.start, lines: row.lines, total: row.total, currency: req.company.currency || '₹', paid_by: req.user.id });
    if (error?.code === TAKEN) return refuse(res, 409, 'This month is marked as paid already.');
    if (error) throw error;
    if (userId !== req.user.id && row.person.active) {
      const name = new Date(`${month.start}T00:00:00Z`).toLocaleDateString('en-GB', { month: 'long', timeZone: 'UTC' });
      // No amount: a phone shows this to whoever is near.
      await tell(req.io, [userId], { company_id: req.company.id, title: 'Your pay', message: `Your pay for ${name} is marked as paid.`, type: 'PAY', link: `/pay?month=${month.start.slice(0, 7)}` }, { actor_id: req.user.id });
    }
    res.status(201).json({ success: true });
  } catch (error) { failed(res, error, 'Could not mark it as paid.'); }
};

// DELETE /pay/months/:paidId   Marked by mistake: it is worked out again from then on.
exports.unmarkPaid = async (req, res) => {
  try {
    const found = isUuid(req.params.paidId) ? await run(supabaseAdmin.from('pay_months').delete().eq('id', req.params.paidId).eq('company_id', req.company.id).select('id')) : [];
    if (!found.length) return refuse(res, 404, 'This is no longer there.');
    res.status(200).json({ success: true });
  } catch (error) { failed(res, error, 'Could not change it.'); }
};
