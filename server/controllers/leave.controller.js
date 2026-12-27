const { supabaseAdmin } = require('../config/supabase');
const { can, canFor } = require('../utils/permissions');
const { LEAVE_TYPES, normalizeEnum, upper } = require('../utils/enums');
const { isUuid } = require('../utils/input');
const { clock } = require('../utils/clock');
const { COLUMN, countDays, yearOf, loadRules, loadBalances, effectOf } = require('../utils/leave');
const { leaveDaysError } = require('./attendance.controller');

const fail = (res, error, message) => {
  console.error('Leave Balance Error:', error.message);
  res.status(500).json({ success: false, message });
};

/** Reads { CASUAL: 12, SICK: null, ... }. A missing or null number means none. Returns { value } or { error }. */
const readDays = (sent) => {
  const value = {};
  for (const type of LEAVE_TYPES) {
    const days = sent?.[type] ?? null;
    if (days !== null && !(Number.isInteger(days) && days >= 0 && days <= 366)) return { error: 'Use whole days from 0 to 366, or leave it empty.' };
    value[type] = days;
  }
  return { value };
};

const rulesFor = (row) => row && {
  days: Object.fromEntries(LEAVE_TYPES.map((type) => [type, row[COLUMN[type]]])),
  yearStartMonth: row.year_start_month,
  saturdayOff: row.saturday_off,
};

/**
 * This leave year: the caller's own balance, and those of the people whose leave they decide on. An Owner does not
 * ask for leave, so has none. `rules` is null until the Owner sets them.
 */
exports.getBalances = async (req, res) => {
  try {
    const companyId = req.company.id;
    const { rules } = await loadRules(companyId);
    if (!rules) return res.status(200).json({ success: true, rules: null, year: null, me: null, people: [] });

    const members = await supabaseAdmin.from('company_members')
      .select('user_id, role').eq('company_id', companyId).eq('status', 'ACTIVE').neq('role', 'OWNER');
    if (members.error) throw members.error;
    const ids = members.data.map((m) => m.user_id);
    const isMine = (id) => id === req.user.id;
    const theirs = ids.filter((id) => !isMine(id) && (canFor(req, 'LEAVE_DECIDE', id) || can(req, 'LEAVE_RULES')));
    const shown = [...theirs, ...ids.filter(isMine)];

    const { today } = clock();
    const year = yearOf(today, rules.year_start_month);
    const [{ own, balanceOf }, profiles] = await Promise.all([
      loadBalances(companyId, rules, shown, today, today),
      theirs.length ? supabaseAdmin.from('profiles').select('id, name, avatar_url').in('id', theirs) : { data: [] },
    ]);
    if (profiles.error) throw profiles.error;
    const types = (id) => LEAVE_TYPES.map((type) => balanceOf(id, type, year)).filter(Boolean);

    res.status(200).json({
      success: true,
      rules: rulesFor(rules),
      year,
      me: shown.some(isMine) ? types(req.user.id) : null,
      people: profiles.data
        .map((p) => ({ id: p.id, name: p.name, avatar_url: p.avatar_url, types: types(p.id), ...(canFor(req, 'LEAVE_RULES', p.id) ? { own: own(p.id) } : {}) }))
        .sort((a, b) => String(a.name).localeCompare(String(b.name))),
    });
  } catch (error) { fail(res, error, 'Could not load the days left.'); }
};

/** For the form: how many days a leave would take, the holidays in it, and what the caller has left. */
exports.preview = async (req, res) => {
  const { startDate, endDate } = req.query;
  const type = normalizeEnum(req.query.leaveType, LEAVE_TYPES, upper);
  const wrong = type ? leaveDaysError(startDate, endDate) : 'Choose a type.';
  if (wrong) return res.status(400).json({ success: false, message: wrong });
  try {
    const { rules, holidays, named } = await loadRules(req.company.id);
    const days = countDays(startDate, endDate, rules, holidays);
    const closed = [...new Set(named.filter((h) => startDate <= h.day && h.day <= endDate).map((h) => h.name))];
    if (!rules) return res.status(200).json({ success: true, days, closed, balance: null });
    const { balanceOf } = await loadBalances(req.company.id, rules, [req.user.id], startDate, endDate);
    const leave = { user_id: req.user.id, leave_type: type, start_date: startDate, end_date: endDate };
    res.status(200).json({ success: true, days, closed, balance: effectOf(leave, rules, balanceOf) });
  } catch (error) { fail(res, error, 'Could not count the days.'); }
};

exports.saveRules = async (req, res) => {
  const { days, yearStartMonth, saturdayOff } = req.body;
  const { value, error: wrong } = readDays(days);
  if (wrong) return res.status(400).json({ success: false, message: wrong });
  if (![1, 4].includes(yearStartMonth)) return res.status(400).json({ success: false, message: 'Choose when the leave year starts.' });
  try {
    const { data, error } = await supabaseAdmin.from('leave_rules').upsert({
      company_id: req.company.id,
      ...Object.fromEntries(LEAVE_TYPES.map((type) => [COLUMN[type], value[type]])),
      year_start_month: yearStartMonth,
      saturday_off: saturdayOff === true,
    }, { onConflict: 'company_id' }).select().single();
    if (error) throw error;
    res.status(200).json({ success: true, message: 'Leave rules saved.', rules: rulesFor(data) });
  } catch (error) { fail(res, error, 'Could not save the leave rules.'); }
};

/** Gives one person different numbers. An empty number goes back to the company's. */
exports.savePerson = async (req, res) => {
  const { userId } = req.params;
  const { value, error: wrong } = readDays(req.body.days);
  if (wrong) return res.status(400).json({ success: false, message: wrong });
  if (!canFor(req, 'LEAVE_RULES', userId)) return res.status(403).json({ success: false, message: 'You cannot change the days of this person.' });
  try {
    const { data: member, error: memberError } = isUuid(userId)
      ? await supabaseAdmin.from('company_members').select('user_id').eq('company_id', req.company.id).eq('user_id', userId).eq('status', 'ACTIVE').maybeSingle()
      : {};
    if (memberError) throw memberError;
    if (!member) return res.status(404).json({ success: false, message: 'Person not found.' });

    const mine = (query) => query.eq('company_id', req.company.id).eq('user_id', userId);
    const set = LEAVE_TYPES.filter((type) => value[type] !== null);
    const empty = LEAVE_TYPES.filter((type) => value[type] === null);
    if (set.length) {
      const { error } = await supabaseAdmin.from('leave_allowances').upsert(
        set.map((type) => ({ company_id: req.company.id, user_id: userId, leave_type: type, days: value[type] })),
        { onConflict: 'company_id,user_id,leave_type' },
      );
      if (error) throw error;
    }
    if (empty.length) {
      const { error } = await mine(supabaseAdmin.from('leave_allowances').delete()).in('leave_type', empty);
      if (error) throw error;
    }
    res.status(200).json({ success: true, message: 'Days saved.' });
  } catch (error) { fail(res, error, 'Could not save the days.'); }
};
