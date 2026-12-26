// The owner closes a company, opens it again, or takes its data along (docs/close-company.md).
const { supabaseAdmin } = require('../config/supabase');
const { proveIdentity } = require('../utils/prove-identity');
const { isUuid } = require('../utils/input');
const { tell } = require('../utils/notify');
const { announce } = require('../utils/live');
const { emptyCompany } = require('../src/socket');
const { REOPEN_DAYS } = require('../config/closing');
const { companyData } = require('../utils/company-data');

const run = async (name, args) => {
  const { data, error } = await supabaseAdmin.rpc(name, args);
  if (error) throw error;
  return data;
};

/** Tells everyone in it. What happened is already saved, so this never throws. The notice outlives the company, so it does not belong to it. */
const tellEveryone = async (io, companyId, by, alert) => {
  try {
    const { data, error } = await supabaseAdmin.from('company_members').select('user_id').eq('company_id', companyId).eq('status', 'ACTIVE');
    if (error) throw error;
    await tell(io, data.map((m) => m.user_id).filter((id) => id !== by), { company_id: null, link: '/dashboard', ...alert }, { actor_id: by });
  } catch (error) {
    console.error('Closing notice error:', error.message);
  }
};

const sameName = (a, b) => String(a || '').trim().toLowerCase() === String(b || '').trim().toLowerCase();

// POST /api/companies/:companyId/close   { name, password }   (Owner)
exports.closeCompany = async (req, res) => {
  try {
    const { name, password } = req.body || {};
    // A real owner only: a Super Admin passes authorizeRoles without being one.
    if (req.membership.user_id !== req.user.id) return res.status(403).json({ success: false, message: 'Only the owner can close the company.' });
    if (typeof name !== 'string' || !sameName(name, req.company.name)) {
      return res.status(400).json({ success: false, code: 'WRONG_NAME', message: `Write the name of the company: ${req.company.name}` });
    }
    const problem = await proveIdentity(req.user.id, password);
    if (problem) return res.status(problem.status).json({ success: false, code: problem.code, message: problem.message });

    const result = await run('close_company', { p_company: req.company.id, p_user: req.user.id });
    if (result.status !== 'CLOSED') {
      return res.status(409).json({ success: false, message: result.status === 'NOT_OWNER' ? 'Only the owner can close the company.' : 'This company is not open.' });
    }
    announce(req.io, req.company.id, 'company'); // open apps leave it by themselves
    await emptyCompany(req.io, req.company.id).catch((e) => console.error('Leave rooms:', e.message));
    await tellEveryone(req.io, req.company.id, req.user.id, {
      title: `${result.name} is closed`,
      message: `${req.user.name || 'The owner'} closed ${req.company.name}. Your account stays yours.`,
      type: 'COMPANY_CLOSED',
    });
    return res.status(200).json({ success: true, message: 'The company is closed.' });
  } catch (error) {
    console.error('Close Company Error:', error.message);
    return res.status(500).json({ success: false, message: 'Could not close the company. Try again.' });
  }
};

// POST /api/companies/:companyId/reopen   (an owner of it; the database checks that)
exports.reopenCompany = async (req, res) => {
  try {
    const { companyId } = req.params;
    if (!isUuid(companyId)) return res.status(404).json({ success: false, message: 'Company not found.' });
    const result = await run('reopen_company', { p_company: companyId, p_user: req.user.id });
    if (result.status === 'NOT_OWNER') return res.status(404).json({ success: false, message: 'Company not found.' });
    if (result.status === 'TOO_LATE') return res.status(410).json({ success: false, message: `The ${REOPEN_DAYS} days are over, so this company cannot come back.` });
    if (result.status === 'OPEN') {
      await tellEveryone(req.io, companyId, req.user.id, {
        title: `${result.name} is open again`, message: `${req.user.name || 'The owner'} opened ${result.name} again. Everything is as it was.`, type: 'COMPANY_OPENED',
      });
    }
    return res.status(200).json({ success: true, message: 'The company is open.' }); // also when it already was
  } catch (error) {
    console.error('Reopen Company Error:', error.message);
    return res.status(500).json({ success: false, message: 'Could not open the company. Try again.' });
  }
};

// GET /api/companies/:companyId/export   (Owner)
exports.exportCompany = async (req, res) => {
  try {
    if (req.membership.user_id !== req.user.id) return res.status(403).json({ success: false, message: 'Only the owner can download the data.' });
    res.set('Cache-Control', 'no-store');
    return res.status(200).json({ success: true, sheets: await companyData(req.company.id) });
  } catch (error) {
    console.error('Export Company Error:', error.message);
    return res.status(500).json({ success: false, message: 'Could not collect the data. Try again.' });
  }
};
