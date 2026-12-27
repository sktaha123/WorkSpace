// What a department manager may do, and for whom (docs/phase-5-2-department-managers.md).
// Being a department manager is a position (departments.manager_id), not a company role: the
// person stays an Employee, and these powers reach only the members of the departments they manage.
const { supabaseAdmin } = require('../config/supabase');
const { actorRole } = require('./roles');

const nobody = () => ({ departmentIds: new Set(), userIds: new Set() });

/** The departments this person manages, and their active members (never the person themself). */
const loadTeam = async (companyId, userId) => {
  const { data: departments, error } = await supabaseAdmin
    .from('departments').select('id').eq('company_id', companyId).eq('manager_id', userId);
  if (error) throw error;
  if (!departments.length) return nobody();

  const departmentIds = departments.map((d) => d.id);
  const { data: members, error: memberError } = await supabaseAdmin
    .from('company_members').select('user_id')
    .eq('company_id', companyId).eq('status', 'ACTIVE').in('department_id', departmentIds);
  if (memberError) throw memberError;

  return {
    departmentIds: new Set(departmentIds),
    userIds: new Set(members.map((m) => m.user_id).filter((id) => id !== userId)),
  };
};

/** The others on the same step as this Admin or Manager, or above: people they do not decide about. An Owner decides about everyone. */
const loadSeniors = async (companyId, userId, role) => {
  if (!['ADMIN', 'MANAGER'].includes(role)) return new Set();
  const { data, error } = await supabaseAdmin.from('company_members').select('user_id').eq('company_id', companyId)
    .eq('status', 'ACTIVE').in('role', role === 'ADMIN' ? ['OWNER', 'ADMIN'] : ['OWNER', 'ADMIN', 'MANAGER']);
  if (error) throw error;
  return new Set(data.map((m) => m.user_id).filter((id) => id !== userId));
};

/** Middleware, after checkCompanyAccess: whose work and leave this person decides about (utils/permissions.js). */
const withTeam = async (req, res, next) => {
  try {
    const role = actorRole(req);
    req.team = role === 'EMPLOYEE' ? await loadTeam(req.company.id, req.user.id) : nobody();
    req.seniors = await loadSeniors(req.company.id, req.user.id, role);
    next();
  } catch (error) {
    console.error('Load team error:', error.message);
    res.status(500).json({ success: false, message: 'Could not check your department.' });
  }
};

/** True when the caller is the department manager of this person. */
const manages = (req, userId) => Boolean(req.team?.userIds.has(userId));

/** The manager of this person's department, when that is someone else. */
const departmentManagerOf = async (companyId, userId) => {
  const { data: member } = await supabaseAdmin
    .from('company_members').select('department_id')
    .eq('company_id', companyId).eq('user_id', userId).maybeSingle();
  if (!member?.department_id) return null;
  const { data: department } = await supabaseAdmin
    .from('departments').select('manager_id')
    .eq('company_id', companyId).eq('id', member.department_id).maybeSingle();
  return department?.manager_id && department.manager_id !== userId ? department.manager_id : null;
};

module.exports = { loadTeam, loadSeniors, withTeam, manages, departmentManagerOf };
