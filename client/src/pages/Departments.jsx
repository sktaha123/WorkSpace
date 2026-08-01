import React, { useState, useEffect, useCallback } from 'react';
import { useAuth } from '../context/AuthContext';
import { usePermissions } from '../hooks/usePermissions';
import API from '../services/api';
import { Building, Plus, Users, UserPlus, UserMinus, Crown } from 'lucide-react';
import toast from 'react-hot-toast';
import { CardSkeleton } from '../components/SkeletonLoader';
import Modal from '../components/Modal';

export default function Departments() {
  const { activeCompany } = useAuth();
  const { canManageDepartments } = usePermissions();

  const [departments, setDepartments] = useState([]);
  const [companyMembers, setCompanyMembers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [selectedDept, setSelectedDept] = useState(null); // for viewing/managing members modal
  const [showAddMemberModal, setShowAddMemberModal] = useState(false);
  const [targetDeptForAdd, setTargetDeptForAdd] = useState(null);

  const [newDep, setNewDep] = useState({ name: '', description: '', managerId: '' });
  const [selectedUserId, setSelectedUserId] = useState('');
  const [selectedUserRole, setSelectedUserRole] = useState('EMPLOYEE');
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
        toast.success('Department created!');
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

  const handleAddMemberToDept = async (e) => {
    e.preventDefault();
    if (!selectedUserId || !targetDeptForAdd) return;
    setActionLoading(true);
    try {
      const res = await API.post(
        `/companies/${activeCompany.id}/departments/${targetDeptForAdd.id}/members`,
        { userId: selectedUserId, role: selectedUserRole }
      );
      if (res.data.success) {
        toast.success('Member assigned to department!');
        setShowAddMemberModal(false);
        setSelectedUserId('');
        fetchData();
      }
    } catch (err) {
      console.error('Error assigning member:', err);
      toast.error('Failed to assign member.');
    } finally {
      setActionLoading(false);
    }
  };

  const handleRemoveMember = async (deptId, userId, userName) => {
    if (!window.confirm(`Remove ${userName} from this department?`)) return;
    try {
      const res = await API.delete(`/companies/${activeCompany.id}/departments/${deptId}/members/${userId}`);
      if (res.data.success) {
        toast.success('Member removed from department.');
        fetchData();
        // Update local modal state if active
        if (selectedDept) {
          setSelectedDept(prev => prev ? {
            ...prev,
            members: prev.members.filter(m => m.user_id !== userId),
          } : null);
        }
      }
    } catch (err) {
      console.error('Error removing member:', err);
      toast.error('Failed to remove member.');
    }
  };

  const handleChangeRole = async (deptId, userId, newRole) => {
    try {
      const res = await API.patch(
        `/companies/${activeCompany.id}/departments/${deptId}/members/${userId}/role`,
        { role: newRole }
      );
      if (res.data.success) {
        toast.success('Member role updated!');
        fetchData();
      }
    } catch (err) {
      console.error('Error updating role:', err);
      toast.error('Failed to update role.');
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
    <div className="space-y-6 animate-fade-in">
      {/* Header Banner */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight flex items-center gap-2.5">
            <Building className="w-7 h-7 text-[#3f6212] shrink-0" />
            <span>Departments</span>
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 font-medium mt-1">
            Organize teams and manage member roles for <span className="text-slate-900 font-bold">{activeCompany?.name}</span>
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
            <Building className="w-12 h-12 text-slate-300 mx-auto mb-3" />
            <p className="font-extrabold text-slate-900 text-base">No departments added yet</p>
            <p className="text-xs text-slate-500 mt-1 mb-4">Create a department to organize your workforce.</p>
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
            return (
              <div key={dep.id} className="ws-card p-6 flex flex-col justify-between space-y-4 hover:shadow-md transition-shadow">
                <div>
                  <div className="flex items-start justify-between mb-2">
                    <div>
                      <h3 className="text-lg font-extrabold text-slate-900 leading-snug">{dep.name}</h3>
                      <p className="text-xs text-slate-500 font-medium mt-1 line-clamp-2">
                        {dep.description || 'No description provided.'}
                      </p>
                    </div>
                    <div className="w-9 h-9 rounded-2xl bg-[#a3e635]/20 text-[#3f6212] flex items-center justify-center font-bold shrink-0">
                      <Building className="w-4.5 h-4.5" />
                    </div>
                  </div>
                </div>

                {/* Members preview */}
                <div className="space-y-3 pt-3 border-t border-slate-100">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-500 font-medium">Manager: <strong className="text-slate-900 font-bold">{dep.manager?.name || 'Unassigned'}</strong></span>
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
                              className="w-7 h-7 rounded-full bg-slate-900 text-white font-bold text-[10px] flex items-center justify-center ring-2 ring-white overflow-hidden"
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
                          <div className="w-7 h-7 rounded-full bg-slate-200 text-slate-700 font-bold text-[10px] flex items-center justify-center ring-2 ring-white">
                            +{deptMembers.length - 5}
                          </div>
                        )}
                      </div>

                      <button
                        onClick={() => setSelectedDept(dep)}
                        className="text-[11px] font-bold text-[#3f6212] hover:underline"
                      >
                        View Members →
                      </button>
                    </div>
                  )}

                  {/* Actions */}
                  {canManageDepartments && (
                    <button
                      onClick={() => { setTargetDeptForAdd(dep); setShowAddMemberModal(true); }}
                      className="ws-btn-secondary w-full py-2 text-xs flex items-center justify-center gap-1.5"
                    >
                      <UserPlus className="w-3.5 h-3.5" />
                      <span>Add Member</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Create Department Modal */}
      <Modal
        isOpen={showCreateModal}
        onClose={() => setShowCreateModal(false)}
        title="Create Department"
        footer={
          <>
            <button type="button" onClick={() => setShowCreateModal(false)} className="ws-btn-secondary text-xs">
              Cancel
            </button>
            <button
              type="submit"
              form="create-dept-form"
              disabled={actionLoading || !newDep.name.trim()}
              className="ws-btn-primary text-xs disabled:opacity-50"
            >
              {actionLoading ? 'Creating...' : 'Create Department'}
            </button>
          </>
        }
      >
        <form id="create-dept-form" onSubmit={handleCreateDepartment} className="space-y-4 text-xs">
          <div className="space-y-1">
            <label className="block text-slate-700 font-bold uppercase tracking-wide">Department Name *</label>
            <input
              type="text" required
              value={newDep.name}
              onChange={e => setNewDep({ ...newDep, name: e.target.value })}
              className="ws-input w-full"
              placeholder="e.g. Software Engineering"
            />
          </div>

          <div className="space-y-1">
            <label className="block text-slate-700 font-bold uppercase tracking-wide">Assign Manager</label>
            <select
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
            <label className="block text-slate-700 font-bold uppercase tracking-wide">Description</label>
            <textarea
              rows={3}
              value={newDep.description}
              onChange={e => setNewDep({ ...newDep, description: e.target.value })}
              className="ws-input w-full resize-none"
              placeholder="Team scope and responsibilities..."
            />
          </div>
        </form>
      </Modal>

      {/* Add Member to Department Modal */}
      <Modal
        isOpen={showAddMemberModal}
        onClose={() => setShowAddMemberModal(false)}
        title={`Add Member to ${targetDeptForAdd?.name || 'Department'}`}
        footer={
          <>
            <button type="button" onClick={() => setShowAddMemberModal(false)} className="ws-btn-secondary text-xs">
              Cancel
            </button>
            <button
              type="submit"
              form="add-dept-member-form"
              disabled={actionLoading || !selectedUserId}
              className="ws-btn-primary text-xs disabled:opacity-50"
            >
              {actionLoading ? 'Assigning...' : 'Assign Member'}
            </button>
          </>
        }
      >
        <form id="add-dept-member-form" onSubmit={handleAddMemberToDept} className="space-y-4 text-xs">
          <div className="space-y-1">
            <label className="block text-slate-700 font-bold uppercase tracking-wide">Select Workspace Member *</label>
            <select
              value={selectedUserId}
              onChange={e => setSelectedUserId(e.target.value)}
              className="ws-input w-full"
              required
            >
              <option value="">Choose a member...</option>
              {companyMembers.map(m => {
                const prof = m.profiles || {};
                const displayName = prof.name || prof.username || 'User';
                return (
                  <option key={m.user_id} value={m.user_id}>
                    {displayName} — Current Role: {m.role}
                  </option>
                );
              })}
            </select>
          </div>

          <div className="space-y-1">
            <label className="block text-slate-700 font-bold uppercase tracking-wide">Assign Role</label>
            <select
              value={selectedUserRole}
              onChange={e => setSelectedUserRole(e.target.value)}
              className="ws-input w-full"
            >
              <option value="EMPLOYEE">Employee</option>
              <option value="MANAGER">Manager</option>
              <option value="ADMIN">Admin</option>
            </select>
          </div>
        </form>
      </Modal>

      {/* Department Members List Modal */}
      <Modal
        isOpen={!!selectedDept}
        onClose={() => setSelectedDept(null)}
        title={`${selectedDept?.name || 'Department'} Members (${selectedDept?.members?.length || 0})`}
        maxWidth="max-w-lg"
      >
        <div className="space-y-3">
          {selectedDept?.members?.map(m => {
            const prof = m.profile || {};
            const isManager = selectedDept.manager_id === m.user_id;

            return (
              <div key={m.id} className="p-3 rounded-2xl bg-slate-50 border border-slate-200/80 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-xl bg-slate-900 text-white font-bold flex items-center justify-center text-xs shrink-0 overflow-hidden">
                    {prof.avatar_url ? (
                      <img src={prof.avatar_url} alt="" className="w-full h-full object-cover" />
                    ) : (
                      prof.name?.charAt(0)?.toUpperCase() || 'U'
                    )}
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <p className="font-extrabold text-slate-900 text-xs truncate">{prof.name || 'User'}</p>
                      {isManager && <Crown className="w-3.5 h-3.5 text-amber-500 shrink-0" title="Department Manager" />}
                    </div>
                    <p className="text-[10px] text-slate-400 font-medium">@{prof.username || 'user'}</p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {canManageDepartments ? (
                    <select
                      value={m.role}
                      onChange={e => handleChangeRole(selectedDept.id, m.user_id, e.target.value)}
                      className="bg-white text-slate-800 border border-slate-200 text-[10px] font-bold rounded-lg px-2 py-1 outline-none"
                    >
                      <option value="EMPLOYEE">Employee</option>
                      <option value="MANAGER">Manager</option>
                      <option value="ADMIN">Admin</option>
                    </select>
                  ) : (
                    <span className="ws-badge ws-badge-gray text-[10px]">{m.role}</span>
                  )}

                  {canManageDepartments && (
                    <button
                      onClick={() => handleRemoveMember(selectedDept.id, m.user_id, prof.name || 'member')}
                      className="p-1 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 transition"
                      title="Remove from department"
                    >
                      <UserMinus className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}

          {(!selectedDept?.members || selectedDept.members.length === 0) && (
            <div className="py-8 text-center text-slate-400 text-xs">
              <Users className="w-8 h-8 mx-auto mb-2 opacity-50" />
              No members assigned to this department yet.
            </div>
          )}
        </div>
      </Modal>
    </div>
  );
}
