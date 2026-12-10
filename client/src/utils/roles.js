// Roles the signed-in user may grant. Mirrors server/utils/roles.js (ASSIGNABLE);
// the server enforces the rule, this only decides which options to show.
export const assignableRoles = (userRole, isSuperAdmin) => {
  if (isSuperAdmin || userRole === 'OWNER') return ['EMPLOYEE', 'MANAGER', 'ADMIN', 'OWNER'];
  if (userRole === 'ADMIN') return ['EMPLOYEE', 'MANAGER'];
  return [];
};

export const roleLabel = (role) => role.charAt(0) + role.slice(1).toLowerCase();

export const OWNER_WARNING = 'Make this member an Owner? Owners cannot be demoted afterwards.';
