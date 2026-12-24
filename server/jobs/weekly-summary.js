const { supabaseAdmin } = require('../config/supabase');
const { pushNotification } = require('../utils/push');
const logger = require('../utils/logger');
const { clock, mondayOf } = require('../utils/clock');
const { MANAGER_ROLES } = require('../utils/roles');
const { weeklySummary, inShort } = require('../utils/weekly-summary');

const FROM_HOUR = 9;
const UNTIL_HOUR = 20;

const read = async (query) => {
  const { data, error } = await query;
  if (error) throw error;
  return data;
};

/** Marks the company as told about this Monday. False when that was done before, also by another server. */
const claim = async (company, monday) => {
  const last = company.weekly_summary_on;
  const update = supabaseAdmin.from('companies').update({ weekly_summary_on: monday }).eq('id', company.id);
  // Only if nobody changed it since it was read. An or() filter here fails on the live API.
  const rows = await read((last ? update.eq('weekly_summary_on', last) : update.is('weekly_summary_on', null)).select('id'));
  return rows.length > 0;
};

const tell = async (io, company, now) => {
  const [message, managers] = await Promise.all([
    weeklySummary(company.id, now).then(inShort),
    read(supabaseAdmin.from('company_members').select('user_id').eq('company_id', company.id).eq('status', 'ACTIVE').in('role', MANAGER_ROLES)),
  ]);
  if (!message || !managers.length) return 0;
  const notifications = await read(supabaseAdmin.from('notifications').insert(managers.map((m) => ({
    user_id: m.user_id,
    company_id: company.id,
    title: `Last week at ${company.name}`,
    message,
    type: 'WEEKLY_SUMMARY',
    link: '/dashboard/week',
    is_read: false,
  }))).select());
  notifications.forEach((notification) => {
    io?.to(`user_${notification.user_id}`).emit('notification', notification);
    pushNotification(notification);
  });
  return notifications.length;
};

let running = false;

/**
 * On Monday from 9:00, tells the owners, admins and managers of every company how last week went. Safe to run as often
 * as you like. Returns how many notifications were created.
 */
const sendWeeklySummaries = async (io, now = new Date()) => {
  const { today, hour } = clock(now);
  if (running || today !== mondayOf(today) || hour < FROM_HOUR || hour >= UNTIL_HOUR) return 0;
  running = true;
  let sent = 0;
  try {
    const companies = await read(supabaseAdmin.from('companies').select('id, name, status, weekly_summary_on')
      .or(`weekly_summary_on.is.null,weekly_summary_on.lt.${today}`));
    for (const company of companies.filter((c) => c.status !== 'SUSPENDED')) {
      let claimed = false;
      try {
        claimed = await claim(company, today);
        if (claimed) sent += await tell(io, company, now);
      } catch (error) {
        logger.error('weekly_summary_failed', { message: error.message });
        // Give the claim back, so the next run tries again.
        if (claimed) await supabaseAdmin.from('companies').update({ weekly_summary_on: company.weekly_summary_on }).eq('id', company.id);
      }
    }
    if (sent) logger.info('weekly_summaries_sent', { count: sent });
  } catch (error) {
    logger.error('weekly_summaries_failed', { message: error.message });
  } finally {
    running = false;
  }
  return sent;
};

module.exports = { sendWeeklySummaries };
