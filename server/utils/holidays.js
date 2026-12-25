// The days a company is closed (docs/holidays.md). Days are written YYYY-MM-DD.
const { supabaseAdmin } = require('../config/supabase');

const read = async (query) => {
  const { data, error } = await query;
  if (error) throw error;
  return data;
};

/** Every closed day of a company, first day first: [{ day, name }]. */
const loadHolidays = (companyId) => read(supabaseAdmin.from('holidays').select('day, name')
  .eq('company_id', companyId).order('day', { ascending: true }));

/** Which of these companies are closed on which of these days: a function (companyId, day) => boolean. */
const closedOn = async (companyIds, days) => {
  if (!companyIds.length || !days.length) return () => false;
  const rows = await read(supabaseAdmin.from('holidays').select('company_id, day')
    .in('company_id', [...new Set(companyIds)]).in('day', [...new Set(days)]));
  const closed = new Set(rows.map((h) => `${h.company_id}|${h.day}`));
  return (companyId, day) => closed.has(`${companyId}|${day}`);
};

module.exports = { loadHolidays, closedOn };
