const { supabaseAdmin } = require('../config/supabase');
const { isUuid } = require('../utils/input');
const { withPhotos } = require('../utils/notice-photos');

// GET /api/notifications
exports.getNotifications = async (req, res) => {
  try {
    const { type, unreadOnly } = req.query;
    // Several types at once, such as everything about tasks: types=TASK_DUE,TASK_LATE
    const types = typeof req.query.types === 'string' && /^[A-Z_,]{1,1000}$/.test(req.query.types) ? req.query.types.split(',').filter(Boolean) : [];
    const whole = (value, usual, most) => (/^\d{1,6}$/.test(value) ? Math.min(Number(value), most) : usual);
    const limit = Math.max(1, whole(req.query.limit, 30, 100));
    const offset = whole(req.query.offset, 0, 100000);

    let query = supabaseAdmin
      .from('notifications')
      .select('*, actor:profiles!notifications_actor_id_fkey(name, username, avatar_url), company:companies(name, logo)', { count: 'exact' })
      .eq('user_id', req.user.id)
      .order('created_at', { ascending: false })
      .range(offset, offset + limit - 1);

    if (type) query = query.eq('type', type);
    if (types.length) query = query.in('type', types);
    if (unreadOnly === 'true') query = query.eq('is_read', false);

    const [{ data: notifications, count, error }, { count: unreadCount, error: countError }] = await Promise.all([
      query,
      supabaseAdmin
        .from('notifications')
        .select('id', { count: 'exact', head: true })
        .eq('user_id', req.user.id)
        .eq('is_read', false),
    ]);
    if (error || countError) throw error || countError;

    res.status(200).json({
      success: true,
      notifications: await withPhotos(req.user.id, notifications || []),
      total: count || 0,
      unreadCount: unreadCount || 0,
    });
  } catch (error) {
    console.error('Get Notifications Error:', error.message);
    res.status(500).json({ success: false, message: 'Could not load notifications. Try again.' });
  }
};

// PATCH /api/notifications/:id/read
exports.markAsRead = async (req, res) => {
  try {
    const { id } = req.params;
    if (!isUuid(id)) return res.status(404).json({ success: false, message: 'Notification not found.' });

    const { data: notification, error } = await supabaseAdmin
      .from('notifications')
      .update({ is_read: true })
      .eq('id', id)
      .eq('user_id', req.user.id)
      .select()
      .maybeSingle();

    if (error) throw error;
    if (!notification) return res.status(404).json({ success: false, message: 'Notification not found.' });

    res.status(200).json({ success: true, notification });
  } catch (error) {
    console.error('Mark Read Error:', error.message);
    res.status(500).json({ success: false, message: 'Could not update notification. Try again.' });
  }
};

// PATCH /api/notifications/read-all
exports.markAllAsRead = async (req, res) => {
  try {
    const { error } = await supabaseAdmin
      .from('notifications')
      .update({ is_read: true })
      .eq('user_id', req.user.id)
      .eq('is_read', false);

    if (error) throw error;

    res.status(200).json({ success: true, message: 'All notifications marked as read.' });
  } catch (error) {
    console.error('Mark All Read Error:', error.message);
    res.status(500).json({ success: false, message: 'Could not mark all as read. Try again.' });
  }
};

// DELETE /api/notifications/:id
exports.deleteNotification = async (req, res) => {
  try {
    const { id } = req.params;
    if (!isUuid(id)) return res.status(404).json({ success: false, message: 'Notification not found.' });

    const { error } = await supabaseAdmin
      .from('notifications')
      .delete()
      .eq('id', id)
      .eq('user_id', req.user.id);

    if (error) throw error;

    res.status(200).json({ success: true, message: 'Notification deleted.' });
  } catch (error) {
    console.error('Delete Notification Error:', error.message);
    res.status(500).json({ success: false, message: 'Could not delete notification. Try again.' });
  }
};
