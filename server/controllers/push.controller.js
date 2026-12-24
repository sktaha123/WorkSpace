const { supabaseAdmin } = require('../config/supabase');
const { isMissingTable } = require('../utils/chats');
const { parseSubscription, publicKey } = require('../utils/push');

// GET /api/push/key: null means alerts are not available, and the app hides the switch.
exports.getKey = async (req, res) => {
  try {
    if (!publicKey()) return res.json({ success: true, key: null });
    const { error } = await supabaseAdmin.from('push_subscriptions').select('id').limit(1);
    if (error && !isMissingTable(error)) throw error;
    return res.json({ success: true, key: error ? null : publicKey() });
  } catch (error) {
    console.error('Push Key Error:', error.message);
    return res.status(500).json({ success: false, message: 'Could not check phone alerts.' });
  }
};

// POST /api/push/subscriptions
exports.subscribe = async (req, res) => {
  try {
    const subscription = parseSubscription(req.body);
    if (!subscription) return res.status(400).json({ success: false, message: 'This browser cannot receive alerts.' });
    // A device belongs to whoever signed in on it last.
    const { error } = await supabaseAdmin
      .from('push_subscriptions')
      .upsert({ ...subscription, user_id: req.user.id }, { onConflict: 'endpoint' });
    if (error) throw error;
    return res.status(201).json({ success: true });
  } catch (error) {
    console.error('Push Subscribe Error:', error.message);
    return res.status(500).json({ success: false, message: 'Could not turn on alerts.' });
  }
};

// DELETE /api/push/subscriptions
exports.unsubscribe = async (req, res) => {
  try {
    if (typeof req.body?.endpoint !== 'string') return res.status(400).json({ success: false, message: 'Endpoint is required.' });
    const { error } = await supabaseAdmin
      .from('push_subscriptions').delete().eq('user_id', req.user.id).eq('endpoint', req.body.endpoint);
    if (error && !isMissingTable(error)) throw error;
    return res.json({ success: true });
  } catch (error) {
    console.error('Push Unsubscribe Error:', error.message);
    return res.status(500).json({ success: false, message: 'Could not turn off alerts.' });
  }
};
