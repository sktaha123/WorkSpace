import React, { useState, useEffect, useCallback } from 'react';
import { useAuth } from '../context/AuthContext';
import { usePermissions } from '../hooks/usePermissions';
import API from '../services/api';
import { Building, Plus, Users, UserPlus, UserMinus, Crown,ArrowLeft, X, Check } from 'lucide-react';
import toast from 'react-hot-toast';
import { useConfirm } from '../context/confirmStore';
import { CardSkeleton } from '../components/SkeletonLoader';
import { assignableRoles, roleLabel } from '../utils/roles';

export default function Departments() {
  const confirm = useConfirm();
  const { activeCompany, userRole, isSuperAdmin } = useAuth();
  const { canManageDepartments } = usePermissions();
  // Owners are assigned from the Members page, not here.
  const roles = assignableRoles(userRole, isSuperAdmin).filter((r) => r !== 'OWNER');

  const [departments, setDepartments] = useState([]);
  const [companyMembers, setCompanyMembers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [selectedDept, setSelectedDept] = useState(null);

  const [activeAddDeptId, setActiveAddDeptId] = useState(null);
  const [selectedUserId, setSelectedUserId] = useState('');
  // '' keeps the member's current role.
  const [selectedUserRole, setSelectedUserRole] = useState('');

  const [newDep, setNewDep] = useState({ name: '', description: '', managerId: '' });
  const [actionLoading, setActionLoading] = useState(false);

  const fetchData = useCallback(async () => {
    if (!activeCompany) return;
    try {
      const [deptRes, compRes] = await Promise.all([
        API.get(`/companies/${activeCompany.id}/departments`),
        API.get(`/companies/${activeCompany.id}`),
      ]);
      if (deptRes.data.success) {
        setDepartments(deptRes.data.departments || []);
      }
      if (compRes.data.success) {
        setCompanyMembers(compRes.data.company?.company_members || []);
      }
    } catch (err) {
      console.error('Error fetching department data:', err);
    } finally {
      setLoading(false);
    }
  }, [activeCompany]);

  useEffect(() => {
    setLoading(true);
    fetchData();
  }, [fetchData]);

  const handleCreateDepartment = async (e) => {
    e.preventDefault();
    if (!newDep.name.trim()) return;
    setActionLoading(true);
    try {
      const res = await API.post(`/companies/${activeCompany.id}/departments`, newDep);
      if (res.data.success) {
        toast.success('Department created');
        setShowCreateModal(false);
        setNewDep({ name: '', description: '', managerId: '' });
        fetchData();
      }
    } catch (err) {
      console.error('Error creating department:', err);
      toast.error(err.response?.data?.message || 'Failed to create department.');
    } finally {
      setActionLoading(false);
    }
  };

  const toggleInlineAddMember = (deptId) => {
    if (activeAddDeptId === deptId) {
      setActiveAddDeptId(null);
      setSelectedUserId('');
      setSelectedUserRole('');
    } else {
      setActiveAddDeptId(deptId);
      setSelectedUserId('');
      setSelectedUserRole('');
    }
  };

  const handleAddMemberToDept = async (e, deptId) => {
    e.preventDefault();
    if (!selectedUserId || !deptId) return;
    setActionLoading(true);
    try {
      const res = await API.post(
        `/companies/${activeCompany.id}/departments/${deptId}/members`,
        { userId: selectedUserId, role: selectedUserRole || undefined }
      );
      if (res.data.success) {
        toast.success('Member added to department');
        setActiveAddDeptId(null);
        setSelectedUserId('');
        setSelectedUserRole('');
        fetchData();
      }
    } catch (err) {
      console.error('Error assigning member:', err);
      toast.error(err.response?.data?.message || 'Failed to assign member.');
    } finally {
      setActionLoading(false);
    }
  };

  const handleRemoveMember = async (deptId, userId, userName) => {
    if (!(await confirm({ title: 'Remove from department?', message: `${userName} will be removed from this department. They stay in the company.`, confirmLabel: 'Remove', tone: 'danger' }))) return;
    try {
      const res = await API.delete(`/companies/${activeCompany.id}/departments/${deptId}/members/${userId}`);
      if (res.data.success) {
        toast.success('Member removed from department.');
        fetchData();
        if (selectedDept) {
          setSelectedDept(prev => prev ? {
            ...prev,
            members: prev.members.filter(m => m.user_id !== userId),
          } : null);
        }
      }
    } catch (err) {
      console.error('Error removing member:', err);
      toast.error(err.response?.data?.message || 'Failed to remove member.');
    }
  };

  const handleChangeRole = async (deptId, userId, newRole) => {
    try {
      const res = await API.patch(
        `/companies/${activeCompany.id}/departments/${deptId}/members/${userId}/role`,
        { role: newRole }
      );
      if (res.data.success) {
        toast.success('Role updated');
        fetchData();
      }
    } catch (err) {
      console.error('Error updating role:', err);
      toast.error(err.response?.data?.message || 'Failed to update role.');
    }
  };

  if (loading) {
    return (
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        <CardSkeleton /><CardSkeleton /><CardSkeleton />
      </div>
    );
  }

  return (
    <div className="w-full px-4 sm:px-6 lg:px-8 py-4 sm:py-6 space-y-6 animate-fade-in">
      {/* --- Main View (Hidden when Create Department or View Members is active) --- */}
      {!showCreateModal && !selectedDept && (
        <>
          {/* Header Banner */}
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div>
              <h1 className="text-2xl sm:text-3xl font-extrabold text-fg tracking-tight flex items-center gap-2.5">
                <Building className="w-7 h-7 text-accent-text shrink-0" />
                <span>Departments</span>
              </h1>
              <p className="text-xs sm:text-sm text-fg-3 font-medium mt-1">
                Organize teams and manage member roles for <span className="text-fg font-bold">{activeCompany?.name}</span>
              </p>
            </div>

            {canManageDepartments && (
              <button onClick={() => setShowCreateModal(true)} className="ws-btn-primary shrink-0">
                <Plus className="w-4 h-4" />
                <span>Add Department</span>
              </button>
            )}
          </div>

          {/* Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {departments.length === 0 ? (
              <div className="lg:col-span-3 ws-card p-12 text-center border-dashed">
                <Building className="w-12 h-12 text-fg-3 mx-auto mb-3" />
                <p className="font-extrabold text-fg text-base">No departments added yet</p>
                <p className="text-xs text-fg-3 mt-1 mb-4">Create a department to organize your workforce.</p>
                {canManageDepartments && (
                  <button onClick={() => setShowCreateModal(true)} className="ws-btn-primary">
                    <Plus className="w-4 h-4" />
                    <span>Create Department</span>
                  </button>
                )}
              </div>
            ) : (
              departments.map(dep => {
                const deptMembers = dep.members || [];
                const isAddingMember = activeAddDeptId === dep.id;

                return (
                  <div key={dep.id} className="ws-card p-6 flex flex-col justify-between space-y-4 hover:shadow-md transition-shadow">
                    <div>
                      <div className="flex items-start justify-between mb-2">
                        <div>
                          <h3 className="text-lg font-extrabold text-fg leading-snug">{dep.name}</h3>
                          <p className="text-xs text-fg-3 font-medium mt-1 line-clamp-2">
                            {dep.description || 'No description provided.'}
                          </p>
                        </div>
                        <div className="w-9 h-9 rounded-2xl bg-accent/20 text-accent-text flex items-center justify-center font-bold shrink-0">
                          <Building className="w-4.5 h-4.5" />
                        </div>
                      </div>
                    </div>

                    {/* Members preview */}
                    <div className="space-y-3 pt-3 border-t border-line">
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-fg-3 font-medium">Manager: <strong className="text-fg font-bold">{dep.manager?.name || 'Unassigned'}</strong></span>
                        <span className="ws-badge ws-badge-neon">{deptMembers.length} Members</span>
                      </div>

                      {/* Avatars row */}
                      {deptMembers.length > 0 && (
                        <div className="flex items-center justify-between">
                          <div className="flex -space-x-2 overflow-hidden">
                            {deptMembers.slice(0, 5).map(m => {
                              const prof = m.profile || {};
                              return (
                                <div
                                  key={m.id}
                                  className="w-7 h-7 rounded-full bg-inverse text-inverse-fg font-bold text-[10px] flex items-center justify-center ring-2 ring-surface overflow-hidden"
                                  title={prof.name || 'Member'}
                                >
                                  {prof.avatar_url ? (
                                    <img src={prof.avatar_url} alt="" className="w-full h-full object-cover" />
                                  ) : (
                                    prof.name?.charAt(0)?.toUpperCase() || 'U'
                                  )}
                                </div>
                              );
                            })}
                            {deptMembers.length > 5 && (
                              <div className="w-7 h-7 rounded-full bg-surface-3 text-fg-2 font-bold text-[10px] flex items-center justify-center ring-2 ring-surface">
                                +{deptMembers.length - 5}
                              </div>
                            )}
                          </div>

                          <button
                            onClick={() => setSelectedDept(dep)}
                            className="text-[11px] font-bold text-accent-text hover:underline"
                          >
                            View Members
                          </button>
                        </div>
                      )}

                      {/* Actions */}
                      {canManageDepartments && (
                        <div className="space-y-2">
                          <button
                            type="button"
                            onClick={() => toggleInlineAddMember(dep.id)}
                            className="ws-btn-secondary w-full py-2 text-xs flex items-center justify-center gap-1.5 transition-colors"
                          >
                            {isAddingMember ? <X className="w-3.5 h-3.5" /> : <UserPlus className="w-3.5 h-3.5" />}
                            <span>{isAddingMember ? 'Cancel' : 'Add Member'}</span>
                          </button>

                          {/* --- Smooth Animated Inline Expandable Input Container --- */}
                          <div
                            className={`grid transition-all duration-300 ease-in-out ${isAddingMember ? 'grid-rows-[1fr] opacity-100 mt-2' : 'grid-rows-[0fr] opacity-0 overflow-hidden'
                              }`}
                          >
                            <div className="overflow-hidden">
                              <form
                                onSubmit={(e) => handleAddMemberToDept(e, dep.id)}
                                className="p-3 bg-surface-2 border border-line rounded-xl space-y-2 text-xs animate-fade-in"
                              >
                                <div className="space-y-1">
                                  <label className="block text-[10px] text-fg-2 font-bold uppercase tracking-wider">
                                    Select Workspace Member
                                  </label>
                                  <select
                                    aria-label="Member to add"
                                    value={selectedUserId}
                                    onChange={(e) => setSelectedUserId(e.target.value)}
                                    className="ws-input w-full py-1.5 text-xs bg-surface"
                                    required
                                  >
                                    <option value="">Choose a member...</option>
                                    {companyMembers.map((m) => {
                                      const prof = m.profiles || {};
                                      const displayName = prof.name || prof.username || 'User';
                                      return (
                                        <option key={m.user_id} value={m.user_id}>
                                          {displayName} ({m.role})
                                        </option>
                                      );
                                    })}
                                  </select>
                                </div>

                                <div className="space-y-1">
                                  <label className="block text-[10px] text-fg-2 font-bold uppercase tracking-wider">
                                    Department Role
                                  </label>
                                  <select
                                    aria-label="Role in this department"
                                    value={selectedUserRole}
                                    onChange={(e) => setSelectedUserRole(e.target.value)}
                                    className="ws-input w-full py-1.5 text-xs bg-surface"
                                  >
                                    <option value="">Keep current role</option>
                                    {roles.map((r) => <option key={r} value={r}>{roleLabel(r)}</option>)}
                                  </select>
                                </div>

                                <div className="flex items-center justify-end gap-1.5 pt-1">
                                  <button
                                    type="button"
                                    onClick={() => toggleInlineAddMember(dep.id)}
                                    className="px-2.5 py-1 text-[11px] font-semibold text-fg-3 hover:text-fg rounded-lg transition"
                                  >
                                    Cancel
                                  </button>
                                  <button
                                    type="submit"
                                    disabled={actionLoading || !selectedUserId}
                                    className="ws-btn-primary py-1 px-3 text-[11px] flex items-center gap-1 disabled:opacity-50"
                                  >
                                    <Check className="w-3.5 h-3.5" />
                                    <span>{actionLoading ? 'Saving...' : 'Assign'}</span>
                                  </button>
                                </div>
                              </form>
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </>
      )}

      {/* --- Dedicated Inline Create Department Section --- */}
      {showCreateModal && (
        <div className="w-full max-w-2xl mx-auto py-4 animate-fade-in">
          <div className="bg-surface border border-line rounded-2xl shadow-sm p-5 sm:p-6 space-y-6">
            <div className="flex items-center justify-between border-b border-line pb-4">
              <h2 className="text-lg font-bold text-fg">Create Department</h2>
              <button
                type="button"
                onClick={() => { setShowCreateModal(false); setNewDep({ name: '', description: '', managerId: '' }); }}
                className="text-fg-3 hover:text-fg-2 transition-colors p-1 rounded-lg hover:bg-surface-2"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateDepartment} className="space-y-4 text-xs">
              <div className="space-y-1">
                <label className="block text-fg-2 font-bold uppercase tracking-wide">Department Name *</label>
                <input
                  type="text"
                  required
                  value={newDep.name}
                  onChange={e => setNewDep({ ...newDep, name: e.target.value })}
                  className="ws-input w-full"
                  placeholder="e.g. Software Engineering"
                  autoFocus
                />
              </div>

              <div className="space-y-1">
                <label className="block text-fg-2 font-bold uppercase tracking-wide">Assign Manager</label>
                <select
                  aria-label="Department manager"
                  value={newDep.managerId}
                  onChange={e => setNewDep({ ...newDep, managerId: e.target.value })}
                  className="ws-input w-full"
                >
                  <option value="">Unassigned</option>
                  {companyMembers.map(m => {
                    const prof = m.profiles || {};
                    const displayName = prof.name || prof.username || 'User';
                    return (
                      <option key={m.user_id} value={m.user_id}>
                        {displayName}
                      </option>
                    );
                  })}
                </select>
              </div>

              <div className="space-y-1">
                <label className="block text-fg-2 font-bold uppercase tracking-wide">Description</label>
                <textarea
                  rows={3}
                  value={newDep.description}
                  onChange={e => setNewDep({ ...newDep, description: e.target.value })}
                  className="ws-input w-full resize-none"
                  placeholder="Team scope and responsibilities..."
                />
              </div>

              {/* Action Buttons */}
              <div className="flex flex-col-reverse sm:flex-row justify-end gap-2 pt-4 border-t border-line">
                <button
                  type="button"
                  onClick={() => { setShowCreateModal(false); setNewDep({ name: '', description: '', managerId: '' }); }}
                  className="ws-btn-secondary text-xs w-full sm:w-auto"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={actionLoading || !newDep.name.trim()}
                  className="ws-btn-primary text-xs disabled:opacity-50 w-full sm:w-auto"
                >
                  {actionLoading ? 'Creating...' : 'Create Department'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* --- Dedicated Inline View Members Section --- */}
      {selectedDept && (
        <div className="w-full max-w-3xl mx-auto py-2 animate-fade-in space-y-4">
          {/* Header Banner with Back Button */}
          <div className="flex items-center justify-between pb-4 border-b border-line">
            <div>
              <button
                type="button"
                onClick={() => setSelectedDept(null)}
                className="flex items-center gap-2 text-xs font-extrabold text-fg-2 hover:text-fg transition mb-2"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Back to Departments</span>
              </button>
              <h2 className="text-xl sm:text-2xl font-extrabold text-fg">
                {selectedDept.name}: members ({selectedDept.members?.length || 0})
              </h2>
              <p className="text-xs text-fg-3 font-medium">
                {selectedDept.description || 'Managing assigned team members and roles.'}
              </p>
            </div>

          </div>

          {/* Members List Card */}
          <div className="bg-surface border border-line rounded-2xl p-5 shadow-sm space-y-3">
            {selectedDept.members?.map((m) => {
              const prof = m.profile || {};
              const isManager = selectedDept.manager_id === m.user_id;

              return (
                <div key={m.id} className="p-3.5 rounded-xl bg-surface-2 border border-line flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-full bg-inverse text-inverse-fg font-bold flex items-center justify-center text-xs shrink-0 overflow-hidden">
                      {prof.avatar_url ? (
                        <img src={prof.avatar_url} alt="" className="w-full h-full object-cover" />
                      ) : (
                        prof.name?.charAt(0)?.toUpperCase() || 'U'
                      )}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <p className="font-extrabold text-fg text-xs truncate">{prof.name || 'User'}</p>
                        {isManager && <Crown className="w-3.5 h-3.5 text-warn shrink-0" title="Department Manager" />}
                      </div>
                      <p className="text-[10px] text-fg-3 font-medium">@{prof.username || 'user'}</p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {canManageDepartments && m.role !== 'OWNER' && (roles.includes('ADMIN') || m.role !== 'ADMIN') ? (
                      <select
                        value={m.role}
                        onChange={(e) => handleChangeRole(selectedDept.id, m.user_id, e.target.value)}
                        className="bg-surface text-fg border border-line text-[11px] font-bold rounded-lg px-2.5 py-1 outline-none"
                      >
                        {roles.map((r) => <option key={r} value={r}>{roleLabel(r)}</option>)}
                      </select>
                    ) : (
                      <span className="ws-badge ws-badge-gray text-[10px]">{m.role}</span>
                    )}

                    {canManageDepartments && (
                      <button
                        onClick={() => handleRemoveMember(selectedDept.id, m.user_id, prof.name || 'member')}
                        className="p-1.5 rounded-lg text-fg-3 hover:text-bad hover:bg-bad-soft transition"
                        title="Remove from department"
                      >
                        <UserMinus className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}

            {(!selectedDept.members || selectedDept.members.length === 0) && (
              <div className="py-12 text-center text-fg-3 text-xs">
                <Users className="w-10 h-10 mx-auto mb-2 opacity-40" />
                No members assigned to this department yet.
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}