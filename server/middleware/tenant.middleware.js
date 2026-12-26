const { supabaseAdmin } = require('../config/supabase');
const { announceWhenDone } = require('../utils/live');
const { isUuid } = require('../utils/input');

/**
 * Multi-tenant scoping middleware.
 * Verifies the user is an active member of the target company.
 */
const checkCompanyAccess = async (req, res, next) => {
  try {
    const companyId = req.params.companyId
      || req.headers['x-company-id']
      || req.query.companyId
      || req.body.companyId;

    if (!companyId) {
      return res.status(400).json({ success: false, message: 'Company ID is required.' });
    }

    if (!isUuid(companyId)) {
      return res.status(404).json({ success: false, message: 'Company not found.' });
    }

    const isSuperAdmin = req.user.system_role === 'SUPER_ADMIN';

    // The company and the membership do not depend on each other, so read them together.
    // The checks below still run in the same order as before: company first, then membership.
    const [
      { data: company, error: companyError },
      { data: membership, error: memberError },
    ] = await Promise.all([
      supabaseAdmin.from('companies').select('*').eq('id', companyId).maybeSingle(),
      isSuperAdmin
        ? Promise.resolve({})
        : supabaseAdmin.from('company_members').select('*').eq('company_id', companyId).eq('user_id', req.user.id).maybeSingle(),
    ]);

    // A database that does not answer is not a missing company, and not a person without access.
    if (companyError || memberError) throw companyError || memberError;

    if (!company) {
      return res.status(404).json({ success: false, message: 'Company not found.' });
    }

    if (company.status === 'SUSPENDED' && !isSuperAdmin) {
      return res.status(403).json({ success: false, message: 'This company has been suspended.' });
    }

    if (company.status === 'CLOSED' && !isSuperAdmin) {
      return res.status(403).json({ success: false, code: 'COMPANY_CLOSED', message: 'This company is closed.' });
    }

    // Super Admin bypass
    if (isSuperAdmin) {
      req.company = company;
      req.membership = { role: 'OWNER', status: 'ACTIVE' };
      announceWhenDone(req, res);
      return next();
    }

    // Check active membership
    if (!membership || membership.status !== 'ACTIVE') {
      return res.status(403).json({
        success: false,
        message: 'Access denied. You are not an active member of this company.',
      });
    }

    req.company = company;
    req.membership = membership;
    announceWhenDone(req, res);
    next();
  } catch (error) {
    console.error('Tenant middleware error:', error.message);
    res.status(503).json({ success: false, message: 'Could not open this company just now. Try again in a moment.' });
  }
};

/**
 * RBAC authorization guard.
 * Usage: authorizeRoles('OWNER', 'ADMIN')
 */
const authorizeRoles = (...allowedRoles) => {
  return (req, res, next) => {
    if (!req.membership) {
      return res.status(403).json({ success: false, message: 'Company membership context missing.' });
    }
    if (allowedRoles.includes(req.membership.role) || req.user.system_role === 'SUPER_ADMIN') {
      return next();
    }
    return res.status(403).json({
      success: false,
      message: `Permission denied. Required: [${allowedRoles.join(', ')}]. Your role: ${req.membership.role}`,
    });
  };
};

module.exports = { checkCompanyAccess, authorizeRoles };
