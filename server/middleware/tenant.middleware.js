const { supabaseAdmin } = require('../config/supabase');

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

    // Fetch company
    const { data: company, error: companyError } = await supabaseAdmin
      .from('companies')
      .select('*')
      .eq('id', companyId)
      .single();

    if (companyError || !company) {
      return res.status(404).json({ success: false, message: 'Company not found.' });
    }

    if (company.status === 'SUSPENDED' && req.user.system_role !== 'SUPER_ADMIN') {
      return res.status(403).json({ success: false, message: 'This company has been suspended.' });
    }

    // Super Admin bypass
    if (req.user.system_role === 'SUPER_ADMIN') {
      req.company = company;
      req.membership = { role: 'OWNER', status: 'ACTIVE' };
      return next();
    }

    // Check active membership
    const { data: membership, error: memberError } = await supabaseAdmin
      .from('company_members')
      .select('*')
      .eq('company_id', companyId)
      .eq('user_id', req.user.id)
      .single();

    if (memberError || !membership || membership.status !== 'ACTIVE') {
      return res.status(403).json({
        success: false,
        message: 'Access denied. You are not an active member of this company.',
      });
    }

    req.company = company;
    req.membership = membership;
    next();
  } catch (error) {
    console.error('Tenant middleware error:', error.message);
    res.status(500).json({ success: false, message: 'Tenant validation error.' });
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
