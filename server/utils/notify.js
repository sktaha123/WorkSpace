const { supabaseAdmin } = require('../config/supabase');
const { pushTo } = require('./push');

/**
 * Saves a notice for these people, shows it in open apps and on their phones. What it is about is already done, so
 * this never throws. `related` goes on the saved notice only: { related_entity_id, entity_type }.
 */
const tell = async (io, userIds, alert, related = {}) => {
  try {
    const people = [...new Set(userIds.filter(Boolean))];
    if (!people.length) return;
    const { urgency, ...notice } = alert;
    const { data: sent, error } = await supabaseAdmin.from('notifications')
      .insert(people.map((userId) => ({ ...notice, ...related, user_id: userId, is_read: false }))).select();
    if (error) throw error;
    sent.forEach((notification) => io?.to(`user_${notification.user_id}`).emit('notification', notification));
    pushTo(people, { ...notice, urgency });
  } catch (error) {
    console.error('Notice error:', error.message);
  }
};

module.exports = { tell };
