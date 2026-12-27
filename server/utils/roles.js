// Company role rules. Mirrors private.role_can_assign in supabase/migrations.
// Approved 2026-12-08 (docs/phase-0-plan.md, section 2).

const { roleHas } = require('../config/permissions');

const COMPANY_ROLES = ['OWNER', 'ADMIN', 'MANAGER', 'EMPLOYEE'];
const MANAGER_ROLES = ['OWNER', 'ADMIN', 'MANAGER'];

// Roles an actor may grant. Managers cannot invite or assign roles.
const ASSIGNABLE = {
  OWNER: COMPANY_ROLES,
  ADMIN: ['MANAGER', 'EMPLOYEE'],
  MANAGER: [],
  EMPLOYEE: [],
};

// Existing members an actor may modify or remove. Owners are never listed.
const MANAGEABLE = {
  OWNER: ['ADMIN', 'MANAGER', 'EMPLOYEE'],
  ADMIN: ['MANAGER', 'EMPLOYEE'],
  MANAGER: [],
  EMPLOYEE: [],
};

// Only what the company gave them. Being a Super Admin of the platform says nothing about a company.
const actorRole = (req) => req.membership.role;

/** Whether they have this permission for the whole company (config/permissions.js). */
const can = (req, key) => roleHas(req.company, actorRole(req), key);

const isManager = (req) => MANAGER_ROLES.includes(actorRole(req));
const isOwnerOrAdmin = (req) => ['OWNER', 'ADMIN'].includes(actorRole(req));

const canAssign = (req, role) => Boolean(ASSIGNABLE[actorRole(req)]?.includes(role));
const canManage = (req, member) => Boolean(MANAGEABLE[actorRole(req)]?.includes(member.role));

// B5: nobody approves their own work or leave, except an Owner.
const canReviewOwn = (req) => actorRole(req) === 'OWNER';

/** Returns an error message, or null when the role change is allowed. */
const roleChangeError = (req, member, newRole) => {
  if (!COMPANY_ROLES.includes(newRole)) return 'Invalid role.';
  if (member.role === 'OWNER') return 'An Owner cannot be demoted.';
  if (member.user_id === req.user.id) return 'You cannot change your own role.';
  if (!canManage(req, member) || !canAssign(req, newRole)) return 'You cannot assign that role.';
  return null;
};

module.exports = {
  COMPANY_ROLES,
  MANAGER_ROLES,
  ASSIGNABLE,
  MANAGEABLE,
  actorRole,
  can,
  isManager,
  isOwnerOrAdmin,
  canAssign,
  canManage,
  canReviewOwn,
  roleChangeError,
};
