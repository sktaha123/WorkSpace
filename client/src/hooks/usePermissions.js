import { useMemo } from 'react';
import { useAuth } from '../context/AuthContext';

/**
 * usePermissions — returns role-based permission flags for the current user
 * in the currently active company.
 *
 * Usage:
 *   const { isOwner, canManage, canCreateTask, role } = usePermissions();
 */
export function usePermissions() {
  const { user, companies, activeCompany } = useAuth();

  return useMemo(() => {
    if (!user || !activeCompany) {
      return {
        role: null,
        isOwner: false,
        isAdmin: false,
        isManager: false,
        isEmployee: false,
        isSuperAdmin: false,
        canManage: false,
        canCreateTask: false,
        canApproveLeave: false,
        canManageMembers: false,
        canManageDepartments: false,
      };
    }

    const membership = companies?.find(c => c.companies?.id === activeCompany?.id);
    const role = membership?.role || 'EMPLOYEE';
    const isSuperAdmin = user.system_role === 'SUPER_ADMIN';

    const isOwner = role === 'OWNER';
    const isAdmin = role === 'ADMIN';
    const isManager = role === 'MANAGER';
    const isEmployee = role === 'EMPLOYEE';

    const canManage = isOwner || isAdmin || isManager || isSuperAdmin;
    const canCreateTask = isOwner || isAdmin || isManager || isSuperAdmin;
    const canApproveLeave = isOwner || isAdmin || isManager || isSuperAdmin;
    const canManageMembers = isOwner || isAdmin || isSuperAdmin;
    const canManageDepartments = isOwner || isAdmin || isSuperAdmin;

    return {
      role,
      isOwner,
      isAdmin,
      isManager,
      isEmployee,
      isSuperAdmin,
      canManage,
      canCreateTask,
      canApproveLeave,
      canManageMembers,
      canManageDepartments,
    };
  }, [user, companies, activeCompany]);
}
