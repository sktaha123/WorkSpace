const { supabaseAdmin } = require('../config/supabase');
const { isDay } = require('../utils/input');
const { clock, addDays } = require('../utils/clock');
const { loadHolidays } = require('../utils/holidays');

const NAME_MAX = 60;
const DAYS_AT_ONCE = 31;
const YEAR = 366;

const fail = (res, error, message) => {
  console.error('Holiday Error:', error.message);
  res.status(500).json({ success: false, message });
};

exports.getHolidays = async (req, res) => {
  try {
    res.status(200).json({ success: true, holidays: await loadHolidays(req.company.id) });
  } catch (error) { fail(res, error, 'Could not load the holidays.'); }
};

/** Marks one day, or every day from `day` to `lastDay`, as closed. A day that is marked already keeps its name. */
exports.addHoliday = async (req, res) => {
  const { day } = req.body;
  const lastDay = req.body.lastDay || day;
  const name = typeof req.body.name === 'string' ? req.body.name.trim() : '';
  const wrong = (message) => res.status(400).json({ success: false, message });
  if (!name) return wrong('Give the holiday a name.');
  if (name.length > NAME_MAX) return wrong(`Use at most ${NAME_MAX} letters for the name.`);
  if (!isDay(day) || !isDay(lastDay)) return wrong('Choose a day.');
  if (lastDay < day) return wrong('The last day cannot be before the first day.');
  const { today } = clock();
  if (day < addDays(today, -YEAR) || lastDay > addDays(today, 2 * YEAR)) return wrong('Choose a day in the last year or the next two years.');
  if (lastDay > addDays(day, DAYS_AT_ONCE - 1)) return wrong(`Mark at most ${DAYS_AT_ONCE} days at once.`);

  const days = [];
  for (let next = day; next <= lastDay; next = addDays(next, 1)) days.push(next);
  try {
    const { data, error } = await supabaseAdmin.from('holidays')
      .upsert(days.map((d) => ({ company_id: req.company.id, day: d, name })), { onConflict: 'company_id,day', ignoreDuplicates: true })
      .select('day'); // only the new ones come back
    if (error) throw error;
    if (!data.length) return res.status(409).json({ success: false, message: days.length === 1 ? 'That day is marked already.' : 'Those days are marked already.' });
    res.status(201).json({ success: true, message: 'Holiday added.' });
  } catch (error) { fail(res, error, 'Could not add the holiday.'); }
};

/** Opens the company again on every day from `from` to `to`. */
exports.removeHoliday = async (req, res) => {
  const { from, to } = req.query;
  if (!isDay(from) || !isDay(to)) return res.status(400).json({ success: false, message: 'Choose a day.' });
  try {
    const { data, error } = await supabaseAdmin.from('holidays').delete()
      .eq('company_id', req.company.id).gte('day', from).lte('day', to).select('day');
    if (error) throw error;
    if (!data.length) return res.status(404).json({ success: false, message: 'Holiday not found.' });
    res.status(200).json({ success: true, message: 'Holiday removed.' });
  } catch (error) { fail(res, error, 'Could not remove the holiday.'); }
};
