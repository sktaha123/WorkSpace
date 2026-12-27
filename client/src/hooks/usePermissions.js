import { useMemo } from 'react';
import { useAuth } from '../context/AuthContext';
import { levelOf, roleHas } from '../utils/permissions';

/**
 * What the signed-in person may do in this company: their role there, and what the Owner changed under Settings,
 * Permissions (docs/permissions.md). It decides what the screens offer; the server checks everything again.
 *
 *   may(key)      has it, perhaps only for the people of the department they manage
 *   mayAll(key)   has it for the whole company
 */
export function usePermissions() {
  const { user, companies, activeCompany } = useAuth();

  return useMemo(() => {
    const membership = activeCompany && companies?.find((c) => c.companies?.id === activeCompany.id);
    const role = user && activeCompany ? membership?.role || 'EMPLOYEE' : null;
    // An Employee named as a department's manager: some powers, over that department only.
    const leadsDepartment = role === 'EMPLOYEE' && Boolean(membership?.manages_department);
    const mayAll = (key) => Boolean(role) && roleHas(activeCompany, role, key);
    const may = (key) => mayAll(key) || (leadsDepartment && levelOf(activeCompany, key) === 'LEAD');

    return {
      role,
      // For goals: whoever sets the company's counts as an Admin, and an Admin who does not as a Manager.
      goalRole: ['ADMIN', 'MANAGER'].includes(role) ? (mayAll('GOALS_COMPANY') ? 'ADMIN' : 'MANAGER') : role,
      isOwner: role === 'OWNER',
      pays: role === 'OWNER' || Boolean(membership?.companies?.has_pay), // there is a Pay page for them (docs/pay.md)
      // The daily count: for whoever is paid by number, and whoever checks it (docs/daily-count.md)
      counts: membership?.companies?.counts === 'OWN' || (Boolean(membership?.companies?.counts) && may('COUNTS_CHECK')),
      isAdmin: role === 'ADMIN',
      isManager: role === 'MANAGER',
      isEmployee: role === 'EMPLOYEE',
      isSuperAdmin: user?.system_role === 'SUPER_ADMIN', // the platform's admin console, nothing inside a company
      canManage: ['OWNER', 'ADMIN', 'MANAGER'].includes(role), // sees the work of the whole company
      leadsDepartment,
      may,
      mayAll,
      canCreateTask: may('TASKS_GIVE'),
      canReviewWork: may('TASKS_APPROVE'),
      canApproveLeave: may('LEAVE_DECIDE'),
      canManageProjects: mayAll('PROJECTS_MANAGE'),
      canDeleteProjects: mayAll('PROJECTS_DELETE'),
      canCreateGoals: ['OWNER', 'ADMIN', 'MANAGER'].includes(role),
      canManageMembers: mayAll('PEOPLE_MANAGE'),
      canInviteMembers: mayAll('PEOPLE_INVITE'),
      canManageDepartments: mayAll('DEPARTMENTS'),
      canViewAllAttendance: mayAll('ATTENDANCE_SEE') || mayAll('ATTENDANCE_MARK'),
      canEditCompanyProfile: mayAll('COMPANY_PROFILE'),
      canSubmitVerification: role === 'OWNER',
    };
  }, [user, companies, activeCompany]);
}
