import { useMemo } from 'react';
import { useAuth } from '../context/AuthContext';

/**
 * ROLE HIERARCHY:
 *   OWNER > ADMIN > MANAGER > EMPLOYEE
 *
 * RBAC Permissions Matrix:
 *   Module              OWNER ADMIN MANAGER EMPLOYEE
 *   ─────────────────────────────────────────────────
 *   Manage Members       ✓     ✓       ✗       ✗
 *   Manage Departments   ✓     ✓       ✗       ✗
 *   Create/Edit Project  ✓     ✓       ✓       ✗
 *   Delete Project       ✓     ✓       ✗       ✗
 *   Create Task          ✓     ✓       ✓       ✗
 *   Approve Leave        ✓     ✓       ✓       ✗
 *   View Attendance All  ✓     ✓       ✓       ✗  (own only for EMPLOYEE)
 *   Export Timesheets    ✓     ✓       ✓       ✗
 *   Invite Users         ✓     ✓       ✗       ✗
 *   Manage Channels      ✓     ✓       ✗       ✗
 *   Change Roles         ✓     ✗       ✗       ✗
 *   Delete Company       ✓     ✗       ✗       ✗
 *
 * usePermissions — returns granular role-based permission flags for the
 * current user in the currently active company.
 *
 * Usage:
 *   const { isOwner, canManage, canCreateTask, canInviteMembers, role } = usePermissions();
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
        // Module flags
        canManage: false,
        canCreateTask: false,
        canApproveLeave: false,
        canManageMembers: false,
        canManageDepartments: false,
        canInviteMembers: false,
        canManageProjects: false,
        canDeleteProjects: false,
        canCreateGoals: false,
        canReviewWork: false,
        leadsDepartment: false,
        canViewAllAttendance: false,
        canExportTimesheets: false,
        canManageChannels: false,
        canChangeRoles: false,
        canDeleteCompany: false,
        // New flags
        canEditCompanyProfile: false,
        canSubmitVerification: false,
        canViewVerifications: false,
      };
    }

    const membership = companies?.find(c => c.companies?.id === activeCompany?.id);
    const role = membership?.role || 'EMPLOYEE';
    const isSuperAdmin = user.system_role === 'SUPER_ADMIN';

    const isOwner    = role === 'OWNER';
    const isAdmin    = role === 'ADMIN';
    const isManager  = role === 'MANAGER';
    const isEmployee = role === 'EMPLOYEE';
    // An Employee named as a department's manager: some powers, over that department only.
    const leadsDepartment = isEmployee && Boolean(membership?.manages_department);

    // ── Module Permissions ────────────────────────────────────────────────
    // Manage UI visibility for general editing actions
    const canManage              = isOwner || isAdmin || isManager;

    // Task & Project Management
    const canCreateTask          = isOwner || isAdmin || isManager || leadsDepartment;
    const canManageProjects      = isOwner || isAdmin || isManager;
    const canDeleteProjects      = isOwner || isAdmin;
    const canCreateGoals         = isOwner || isAdmin || isManager;

    // People & Team Management
    const canManageMembers       = isOwner || isAdmin;
    const canManageDepartments   = isOwner || isAdmin;
    const canInviteMembers       = isOwner || isAdmin;
    const canChangeRoles         = isOwner;

    // Leave & HR
    const canApproveLeave        = isOwner || isAdmin || isManager || leadsDepartment;
    const canReviewWork          = canManage || leadsDepartment;

    // Attendance & Timesheets
    const canViewAllAttendance   = isOwner || isAdmin || isManager;
    const canExportTimesheets    = isOwner || isAdmin || isManager;

    // Communication
    const canManageChannels      = isOwner || isAdmin;

    // Danger Zone
    const canDeleteCompany       = isOwner;

    // Company Profile & Verification
    const canEditCompanyProfile  = isOwner || isAdmin;
    const canSubmitVerification  = isOwner;
    const canViewVerifications   = isSuperAdmin;

    return {
      role,
      isOwner,
      isAdmin,
      isManager,
      isEmployee,
      isSuperAdmin,
      // Module flags
      canManage,
      canCreateTask,
      canManageProjects,
      canDeleteProjects,
      canCreateGoals,
      canReviewWork,
      leadsDepartment,
      canApproveLeave,
      canManageMembers,
      canManageDepartments,
      canInviteMembers,
      canChangeRoles,
      canViewAllAttendance,
      canExportTimesheets,
      canManageChannels,
      canDeleteCompany,
      // New flags
      canEditCompanyProfile,
      canSubmitVerification,
      canViewVerifications,
    };
  }, [user, companies, activeCompany]);
}
