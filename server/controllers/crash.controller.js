// Screens that crash (docs/crash-reports.md).
const { supabaseAdmin } = require('../config/supabase');
const { isUuid } = require('../utils/input');
const { tell } = require('../utils/notify');
const { readReport } = require('../utils/crash-report');

// POST /api/crashes   { message, stack, page }   Public: the sign-in screen can crash too. Always 204, there is nothing to do about it.
exports.report = async (req, res) => {
  res.status(204).end();
  try {
    const found = readReport(req.body, req.headers['user-agent']);
    if (!found) return;
    const { data: isNews, error } = await supabaseAdmin.rpc('report_app_error', found);
    if (error) throw error;
    if (!isNews) return;
    const { data: admins, error: adminError } = await supabaseAdmin.from('profiles').select('id').eq('system_role', 'SUPER_ADMIN').is('closing_at', null);
    if (adminError) throw adminError;
    await tell(req.io, admins.map((a) => a.id), {
      company_id: null, title: 'A screen crashed', message: `On ${found.p_page}, ${found.p_device}. Open the admin console to see it.`, type: 'APP_ERROR', link: '/superadmin',
    });
  } catch (error) {
    console.error('Crash Report Error:', error.message);
  }
};

// GET /api/superadmin/crashes
exports.list = async (req, res) => {
  try {
    const { data, error } = await supabaseAdmin.from('app_errors').select('id, page, message, frames, device, times, first_at, last_at').order('last_at', { ascending: false }).limit(100);
    if (error) throw error;
    res.status(200).json({ success: true, crashes: data });
  } catch (error) {
    console.error('Crash List Error:', error.message);
    res.status(500).json({ success: false, message: 'Could not load the problems. Try again.' });
  }
};

// DELETE /api/superadmin/crashes/:id   Fixed. It comes back when it happens again.
exports.remove = async (req, res) => {
  try {
    if (!isUuid(req.params.id)) return res.status(404).json({ success: false, message: 'Not found.' });
    const { error } = await supabaseAdmin.from('app_errors').delete().eq('id', req.params.id);
    if (error) throw error;
    return res.status(200).json({ success: true });
  } catch (error) {
    console.error('Crash Remove Error:', error.message);
    return res.status(500).json({ success: false, message: 'Could not remove it. Try again.' });
  }
};
