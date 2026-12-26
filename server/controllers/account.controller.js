// Deleting an account, and handing over a company first (docs/delete-account.md). The database does each step at once.
const { supabaseAdmin } = require('../config/supabase');
const { proveIdentity } = require('../utils/prove-identity');
const { forgetUser } = require('../utils/signed-in');
const { isUuid } = require('../utils/input');
const { tell } = require('../utils/notify');
const { announce } = require('../utils/live');
const { evictFromCompany } = require('../src/socket');

const run = async (name, args) => {
  const { data, error } = await supabaseAdmin.rpc(name, args);
  if (error) throw error;
  return data;
};

/** Tells the owners and admins of a company. What happened is already saved, so this never throws. */
const tellCompany = async (io, companyId, alert, related) => {
  try {
    const { data, error } = await supabaseAdmin.from('company_members').select('user_id')
      .eq('company_id', companyId).eq('status', 'ACTIVE').in('role', ['OWNER', 'ADMIN']);
    if (error) throw error;
    await tell(io, data.map((m) => m.user_id), { company_id: companyId, link: '/members', ...alert }, related);
    ['company', 'tasks'].forEach((area) => announce(io, companyId, area));
  } catch (error) {
    console.error('Account notice error:', error.message);
  }
};

const REFUSED = {
  SUPER_ADMIN: 'This account runs Goalstrand, so it cannot be deleted here.',
  CLOSING: 'This account is already being deleted.',
  NOT_FOUND: 'Account not found.',
};

// POST /api/auth/account/close
exports.closeAccount = async (req, res) => {
  try {
    const problem = await proveIdentity(req.user.id, req.body?.password);
    if (problem) return res.status(problem.status).json({ success: false, code: problem.code, message: problem.message });

    const result = await run('close_account', { p_user: req.user.id });
    if (result.status === 'OWNER') {
      return res.status(409).json({
        success: false, code: 'OWNER', companies: result.companies,
        message: `You own ${result.companies.join(' and ')}. Hand it to someone else first.`,
      });
    }
    if (result.status !== 'CLOSED') return res.status(409).json({ success: false, message: REFUSED[result.status] || 'Could not delete the account.' });

    forgetUser(req.user.id);
    await Promise.all(result.companies.map(async ({ id, tasks }) => {
      await evictFromCompany(req.io, req.user.id, id).catch((e) => console.error('Leave rooms:', e.message));
      await tellCompany(req.io, id, {
        title: `${result.name} left`,
        message: `${result.name} deleted their account.${tasks ? ` ${tasks === 1 ? '1 open task needs' : `${tasks} open tasks need`} a new person.` : ''}`,
        type: 'EMPLOYEE_REMOVED',
        ...(tasks && { link: '/dashboard' }),
      }, { actor_id: req.user.id });
    }));
    req.io?.in(`user_${req.user.id}`).disconnectSockets(true);
    return res.status(200).json({ success: true, message: 'Your account is closed.' });
  } catch (error) {
    console.error('Close Account Error:', error.message);
    return res.status(500).json({ success: false, message: 'Could not delete the account. Try again.' });
  }
};

// POST /api/auth/account/keep   (the only thing a closing account can do)
exports.keepAccount = async (req, res) => {
  try {
    const result = await run('keep_account', { p_user: req.user.id });
    forgetUser(req.user.id);
    if (result.status === 'TOO_LATE') return res.status(410).json({ success: false, message: 'The 7 days are over, so this account cannot come back.' });
    if (result.status === 'KEPT') {
      const { data } = await supabaseAdmin.from('profiles').select('name').eq('id', req.user.id).maybeSingle();
      await Promise.all(result.companies.map((id) => tellCompany(req.io, id, {
        title: `${data?.name || 'Someone'} is back`, message: `${data?.name || 'Someone'} kept their account.`, type: 'EMPLOYEE_ADDED',
      }, { actor_id: req.user.id })));
    }
    return res.status(200).json({ success: true, message: 'Your account is back.' });
  } catch (error) {
    console.error('Keep Account Error:', error.message);
    return res.status(500).json({ success: false, message: 'Could not do that. Try again.' });
  }
};

// POST /api/companies/:companyId/hand-over   (Owner)
exports.handOver = async (req, res) => {
  try {
    const { userId, password } = req.body || {};
    if (!isUuid(userId)) return res.status(400).json({ success: false, message: 'Choose who takes over.' });
    // A real owner only: a Super Admin passes authorizeRoles without being one.
    if (req.membership.user_id !== req.user.id) return res.status(403).json({ success: false, message: 'Only the owner can hand over the company.' });
    const problem = await proveIdentity(req.user.id, password);
    if (problem) return res.status(problem.status).json({ success: false, code: problem.code, message: problem.message });

    const result = await run('hand_over_company', { p_company: req.company.id, p_from: req.user.id, p_to: userId });
    if (result !== 'DONE') {
      const message = { SAME_PERSON: 'Choose someone else.', NOT_OWNER: 'Only the owner can hand over the company.' }[result]
        || 'That person is no longer in the company.';
      return res.status(409).json({ success: false, message });
    }
    await tell(req.io, [userId], {
      company_id: req.company.id,
      title: `You now own ${req.company.name}`,
      message: `${req.user.name || 'The owner'} handed the company over to you.`,
      type: 'ROLE_CHANGED',
      link: '/members',
    }, { actor_id: req.user.id });
    return res.status(200).json({ success: true, message: 'The company is handed over.' });
  } catch (error) {
    console.error('Hand Over Error:', error.message);
    return res.status(500).json({ success: false, message: 'Could not hand over the company. Try again.' });
  }
};
