const { supabaseAdmin } = require('../config/supabase');
const { isOpen } = require('../config/closing');
const { pushNotification } = require('../utils/push');
const logger = require('../utils/logger');
const { clock, mondayOf } = require('../utils/clock');
const { MANAGER_ROLES } = require('../utils/roles');
const { hasFeature } = require('../config/levels');
const { roleHas, rolesWith } = require('../config/permissions');
const { isMoney } = require('../utils/goal-view');
const weekly = require('../utils/weekly-summary');
const day = require('../utils/day-summary');

const read = async (query) => {
  const { data, error } = await query;
  if (error) throw error;
  return data;
};

/**
 * An alert that tells some people of every company how things went, once per `day`. `column` of companies remembers the
 * last day it was sent. Outside its days and hours it does nothing, so it is safe to run as often as you like.
 * Companies that turned `feature` off are left out, and so are people who do not see reports there.
 * `write(company, now)` returns { title, message }, or a message of null for nothing to tell.
 */
const companyAlert = ({ name, column, roles, from, until, onDay = () => true, type, link, feature, write }) => {
  /** Marks the company as told about this day. False when that was done before, also by another server. */
  const claim = async (company, today) => {
    const last = company[column];
    const update = supabaseAdmin.from('companies').update({ [column]: today }).eq('id', company.id);
    // Only if nobody changed it since it was read. An or() filter here fails on the live API.
    const rows = await read((last ? update.eq(column, last) : update.is(column, null)).select('id'));
    return rows.length > 0;
  };

  const tell = async (io, company, now) => {
    const [{ title, message }, people] = await Promise.all([
      write(company, now),
      read(supabaseAdmin.from('company_members').select('user_id').eq('company_id', company.id).eq('status', 'ACTIVE').in('role', rolesWith(company, 'REPORTS_SEE').filter((role) => roles.includes(role)))),
    ]);
    if (!message || !people.length) return 0;
    const notifications = await read(supabaseAdmin.from('notifications').insert(people.map((m) => ({
      user_id: m.user_id, company_id: company.id, title, message, type, link, is_read: false,
    }))).select());
    notifications.forEach((notification) => {
      io?.to(`user_${notification.user_id}`).emit('notification', notification);
      pushNotification(notification);
    });
    return notifications.length;
  };

  let running = false;
  /** Returns how many notifications were created. */
  return async (io, now = new Date()) => {
    const { today, hour } = clock(now);
    if (running || !onDay(today) || hour < from || hour >= until) return 0;
    running = true;
    let sent = 0;
    try {
      const companies = await read(supabaseAdmin.from('companies').select(`id, name, status, level, extra_features, permissions, ${column}`)
        .or(`${column}.is.null,${column}.lt.${today}`));
      for (const company of companies.filter((c) => isOpen(c) && (!feature || hasFeature(c, feature)))) {
        let claimed = false;
        try {
          claimed = await claim(company, today);
          if (claimed) sent += await tell(io, company, now);
        } catch (error) {
          logger.error(`${name}_failed`, { message: error.message });
          // Give the claim back, so the next run tries again.
          if (claimed) await supabaseAdmin.from('companies').update({ [column]: company[column] }).eq('id', company.id);
        }
      }
      if (sent) logger.info(`${name}_sent`, { count: sent });
    } catch (error) {
      logger.error(`${name}_failed`, { message: error.message });
    } finally {
      running = false;
    }
    return sent;
  };
};

/** On Monday from 9:00: how last week went (docs/weekly-summary.md). */
const sendWeeklySummaries = companyAlert({
  name: 'weekly_summary',
  column: 'weekly_summary_on',
  roles: MANAGER_ROLES,
  from: 9,
  until: 20,
  onDay: (today) => today === mondayOf(today),
  type: 'WEEKLY_SUMMARY',
  link: '/dashboard/week',
  feature: 'REPORTS',
  write: async (company, now) => {
    const summary = await weekly.weeklySummary(company.id, now);
    const shown = hasFeature(company, 'GOALS') ? summary : { ...summary, goals: [], goalCount: 0 };
    return { title: `Last week at ${company.name}`, message: weekly.inShort(shown) };
  },
});

/** One message for Owners and Admins: without money goals when Admins may not see those. */
const forAdmins = (company) => {
  const open = roleHas(company, 'ADMIN', 'GOALS_MONEY') || roleHas(company, 'ADMIN', 'GOALS_COMPANY');
  return (goal) => (open || !goal.keyResults.some(isMoney) ? goal : null);
};

const dayInShort = async (company, now) => {
  const [summary, goals] = await Promise.all([day.daySummary(company.id, now), hasFeature(company, 'GOALS') ? day.goalsToday(company.id, now, () => forAdmins(company)) : []]);
  return day.inShort({ ...summary, goals });
};

/** Every evening from 19:00: how the day went (docs/day-summary.md). */
const sendDaySummaries = companyAlert({
  name: 'day_summary',
  column: 'day_summary_on',
  roles: ['OWNER', 'ADMIN'],
  from: 19,
  until: 22,
  type: 'DAY_SUMMARY',
  link: '/dashboard/day',
  write: async (company, now) => ({ title: `Today at ${company.name}`, message: await dayInShort(company, now) }),
});

module.exports = { sendWeeklySummaries, sendDaySummaries };
