import Avatar from '../components/ui/Avatar';
import Overview from '../components/phone/Overview';
import { useIsPhone } from '../hooks/useIsPhone';
import EmptyState from '../components/EmptyState';
import PageHeader from '../components/PageHeader';
import React, { useState, useCallback } from 'react';
import { useAuth } from '../context/AuthContext';
import useLoad from '../hooks/useLoad';
import LoadFailed from '../components/LoadFailed';
import { usePermissions } from '../hooks/usePermissions';
import API from '../services/api';
import { ChevronRight, Pencil, Plus, Trash2, UserPlus, UserMinus } from 'lucide-react';
import Modal from '../components/Modal';
import toast from 'react-hot-toast';
import { offerUndo } from '../utils/undo';
import { useConfirm } from '../context/confirmStore';
import { RouteSkeleton } from '../components/SkeletonLoader';
import { assignableRoles, roleLabel } from '../utils/roles';
import { Spinner } from '../components/Brand';

const EMPTY_DEP = { name: '', description: '', managerId: '' };

export default function Departments() {
  const confirm = useConfirm();
  const isPhone = useIsPhone();
  const { activeCompany, userRole, isSuperAdmin } = useAuth();
  const companyId = activeCompany?.id;
  const { canManageDepartments } = usePermissions();
  // Owners are assigned from the Members page, not here.
  const roles = assignableRoles(userRole, isSuperAdmin).filter((r) => r !== 'OWNER');

  const [departments, setDepartments] = useState([]);
  const [companyMembers, setCompanyMembers] = useState([]);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [editing, setEditing] = useState(null); // the department open in the edit form
  const [selectedId, setSelectedId] = useState(null);

  const [selectedUserId, setSelectedUserId] = useState('');
  // '' keeps the member's current role.
  const [selectedUserRole, setSelectedUserRole] = useState('');

  const [newDep, setNewDep] = useState(EMPTY_DEP);
  const [actionLoading, setActionLoading] = useState(false);

  const load = useCallback(async () => {
    const [deptRes, compRes] = await Promise.all([
      API.get(`/companies/${companyId}/departments`),
      API.get(`/companies/${companyId}`),
    ]);
    return () => {
      setDepartments(deptRes.data.departments || []);
      setCompanyMembers(compRes.data.company?.company_members || []);
    };
  }, [companyId]);
  const { loading, failed, reload } = useLoad(load, ['departments', 'company']);

  const handleCreateDepartment = async (e) => {
    e.preventDefault();
    if (!newDep.name.trim()) return;
    setActionLoading(true);
    try {
      const res = await API.post(`/companies/${activeCompany.id}/departments`, newDep);
      if (res.data.success) {
        toast.success('Department created');
        closeForm();
        reload();
      }
    } catch (err) {
      console.error('Error creating department:', err);
      toast.error(err.response?.data?.message || 'Could not create the department. Try again.');
    } finally {
      setActionLoading(false);
    }
  };

  const closeForm = () => { setShowCreateModal(false); setEditing(null); setNewDep(EMPTY_DEP); };
  const openEdit = (dep) => {
    setNewDep({ name: dep.name, description: dep.description || '', managerId: dep.manager_id || '' });
    setEditing(dep);
  };

  const handleSaveDepartment = async (e) => {
    e.preventDefault();
    setActionLoading(true);
    try {
      await API.patch(`/companies/${companyId}/departments/${editing.id}`, newDep);
      toast.success('Department saved');
      closeForm();
      reload();
    } catch (err) {
      console.error('Error saving department:', err);
      toast.error(err.response?.data?.message || 'Could not save the department.');
    } finally {
      setActionLoading(false);
    }
  };

  const handleDeleteDepartment = async () => {
    const count = editing.members?.length || 0;
    const people = count === 0 ? 'No one is in it.' : `${count === 1 ? 'The 1 person in it stays' : `The ${count} people in it stay`} in the company, without a department.`;
    if (!(await confirm({ title: `Delete ${editing.name}?`, message: `${people} This cannot be undone.`, confirmLabel: 'Delete department', tone: 'danger' }))) return;
    setActionLoading(true);
    try {
      await API.delete(`/companies/${companyId}/departments/${editing.id}`);
      toast.success('Department deleted');
      closeForm();
      setSelectedId(null);
      reload();
    } catch (err) {
      console.error('Error deleting department:', err);
      toast.error(err.response?.data?.message || 'Could not delete the department.');
    } finally {
      setActionLoading(false);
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
        setSelectedUserId('');
        setSelectedUserRole('');
        reload();
      }
    } catch (err) {
      console.error('Error assigning member:', err);
      toast.error(err.response?.data?.message || 'Could not add them. Try again.');
    } finally {
      setActionLoading(false);
    }
  };

  const handleRemoveMember = async (deptId, userId, userName) => {
    try {
      const res = await API.delete(`/companies/${activeCompany.id}/departments/${deptId}/members/${userId}`);
      if (res.data.success) {
        offerUndo(`${userName} removed from the department`, async () => {
          try { await API.post(`/companies/${activeCompany.id}/departments/${deptId}/members`, { userId }); reload(); }
          catch (err) { toast.error(err.response?.data?.message || 'Could not undo that.'); }
        });
        reload();
      }
    } catch (err) {
      console.error('Error removing member:', err);
      toast.error(err.response?.data?.message || 'Could not remove them. Try again.');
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
        reload();
      }
    } catch (err) {
      console.error('Error updating role:', err);
      toast.error(err.response?.data?.message || 'Could not change the role. Try again.');
    }
  };

  if (loading) return <RouteSkeleton />;
  if (failed) return <LoadFailed onRetry={reload} />;

  // Derived, so the panel always shows what the last fetch returned. Desktop always shows one department
  // beside the list; a phone shows the list until one is chosen.
  const selected = departments.find((dep) => dep.id === selectedId) || (isPhone ? null : departments[0]) || null;
  const members = selected?.members || [];
  const addable = companyMembers.filter((m) => !members.some((x) => x.user_id === m.user_id));
  const placed = new Set(departments.flatMap((dep) => (dep.members || []).map((m) => m.user_id)));
  const people = companyMembers.filter((m) => !m.status || m.status === 'ACTIVE');
  const unplaced = people.filter((m) => !placed.has(m.user_id)).length;
  const unmanaged = departments.filter((dep) => !dep.manager?.name).length;
  const personName = (p) => p?.name || p?.username || 'User';
  const field = 'mb-1.5 block text-xs font-medium text-fg-2';

  const detail = selected && (
    <>
            <div className="flex items-start justify-between gap-3 border-b border-line p-4 sm:p-5">
              <div className="min-w-0">
              <h2 id="department-name" tabIndex={-1} data-autofocus className="outline-none font-display text-2xl font-medium leading-tight tracking-[-0.02em] text-fg">{selected.name}</h2>
              {selected.description && <p className="mt-1 text-sm text-fg-3">{selected.description}</p>}
              </div>
              {canManageDepartments && (
                <button type="button" onClick={() => openEdit(selected)} className="ws-btn-secondary shrink-0"><Pencil className="h-4 w-4" /> Edit</button>
              )}
            </div>

            {canManageDepartments && (
              <form onSubmit={(e) => handleAddMemberToDept(e, selected.id)} className="flex flex-wrap items-end gap-2 border-b border-line p-4 max-lg:order-last max-lg:border-b-0 max-lg:border-t sm:px-5">
                <label className="min-w-[180px] flex-1 max-lg:basis-full">
                  <span className={field}>Add a person</span>
                  <select value={selectedUserId} onChange={(e) => setSelectedUserId(e.target.value)} className="ws-input w-full" required>
                    <option value="">{addable.length ? 'Choose someone' : 'Everyone is already here'}</option>
                    {addable.map((m) => (
                      <option key={m.user_id} value={m.user_id}>{personName(m.profiles)} ({roleLabel(m.role)})</option>
                    ))}
                  </select>
                </label>
                <label className="w-44 max-lg:flex-1">
                  <span className={field}>Role</span>
                  <select value={selectedUserRole} onChange={(e) => setSelectedUserRole(e.target.value)} className="ws-input w-full">
                    <option value="">Keep current role</option>
                    {roles.map((r) => <option key={r} value={r}>{roleLabel(r)}</option>)}
                  </select>
                </label>
                <button type="submit" disabled={actionLoading || !selectedUserId} className="ws-btn-secondary">
                  {actionLoading ? <Spinner className="w-4" /> : <UserPlus className="h-4 w-4" />} {actionLoading ? 'Adding…' : 'Add'}
                </button>
              </form>
            )}

            {members.length === 0 ? (
              <p className="px-5 py-10 text-center text-sm text-fg-3">No one is in this department yet.</p>
            ) : (
              <ul className="divide-y divide-line">
                {members.map((m) => {
                  const prof = m.profile || {};
                  const editable = canManageDepartments && m.role !== 'OWNER' && (roles.includes('ADMIN') || m.role !== 'ADMIN');
                  return (
                    <li key={m.id || m.user_id} className="flex items-center gap-3 px-4 py-3 sm:px-5">
                      <Avatar name={prof.name || prof.username} src={prof.avatar_url} size="md" />
                      <div className="min-w-0 flex-1">
                        <p className="flex flex-wrap items-center gap-x-2 text-sm font-medium text-fg">
                          <span className="truncate">{personName(prof)}</span>
                          {selected.manager_id === m.user_id && <span className="ws-badge ws-badge-blue shrink-0"><span className="lg:hidden">Dept. manager</span><span className="max-lg:hidden">Department manager</span></span>}
                        </p>
                        <p className="truncate text-xs text-fg-3">@{prof.username || 'user'}</p>
                      </div>
                      <div className="flex shrink-0 items-center justify-end gap-2">
                      {editable ? (
                        <select aria-label={`Role of ${personName(prof)}`} value={m.role} onChange={(e) => handleChangeRole(selected.id, m.user_id, e.target.value)} className="ws-input !w-28 py-1.5 text-xs max-lg:!w-32">
                          {roles.map((r) => <option key={r} value={r}>{roleLabel(r)}</option>)}
                        </select>
                      ) : (
                        <span className="ws-badge ws-badge-gray">{roleLabel(m.role)}</span>
                      )}
                      {canManageDepartments && (
                        <button
                          type="button"
                          onClick={() => handleRemoveMember(selected.id, m.user_id, personName(prof))}
                          className="rounded-lg p-1.5 text-fg-3 transition-colors hover:bg-bad-soft hover:text-bad"
                          aria-label={`Remove ${personName(prof)} from ${selected.name}`}
                          title="Remove from department"
                        >
                          <UserMinus className="h-4 w-4" />
                        </button>
                      )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
    </>
  );

  return (
    <div className="w-full space-y-6 px-4 py-4 sm:space-y-8 sm:px-6 sm:py-6 lg:px-8">
      <PageHeader
        title="Departments"
        description="Group people into teams. Each department can have its own goals."
        actions={canManageDepartments && (
          <button type="button" onClick={() => setShowCreateModal(true)} className="ws-btn-primary">
            <Plus className="h-4 w-4" /> Add department
          </button>
        )}
      />

      {departments.length === 0 ? (
        <EmptyState
          scene="people"
          title="No departments yet"
          description="A department is a team, such as Sales or Engineering. Create one, then add its people."
          action={canManageDepartments && (
            <button type="button" onClick={() => setShowCreateModal(true)} className="ws-btn-primary">
              <Plus className="h-4 w-4" /> Add department
            </button>
          )}
        />
      ) : (
        <>
        <Overview
          headline={`${departments.length} ${departments.length === 1 ? 'department' : 'departments'}, ${unmanaged ? `${unmanaged} without a manager` : 'each with a manager'}`}
          segments={[
            { key: 'IN', label: 'In a department', bar: 'bg-fg-2', value: people.length - unplaced },
            { key: 'OUT', label: 'Not in one yet', bar: 'bg-warn', value: unplaced },
          ]}
        />
        <div className="grid grid-cols-1 items-start gap-y-8 lg:gap-x-14 lg:grid-cols-[300px_minmax(0,1fr)]">
          <ul className="ws-section ws-stagger max-lg:divide-y max-lg:divide-line max-lg:border-y max-lg:border-line lg:space-y-px lg:p-2" aria-label="Departments">
            {departments.map((dep) => {
              const active = dep.id === selected?.id;
              const count = dep.members?.length || 0;
              return (
                <li key={dep.id}>
                  <button
                    type="button"
                    aria-current={active ? 'true' : undefined}
                    onClick={() => { setSelectedId(dep.id); setSelectedUserId(''); setSelectedUserRole(''); }}
                    className={`relative flex w-full items-center justify-between gap-3 px-4 py-3.5 text-left sm:px-5 lg:rounded-lg lg:px-3 lg:py-2.5 transition-colors ${active ? 'bg-surface-2' : 'hover:bg-surface-2/60'}`}
                  >
                    {active && <span aria-hidden="true" className="absolute bottom-2 left-0 top-2 w-0.5 bg-fg" />}
                    <span className="min-w-0 max-lg:flex-1">
                      <span className="block truncate text-sm font-medium text-fg">{dep.name}</span>
                      <span className={`block truncate text-xs ${dep.manager?.name ? 'text-fg-3' : 'text-fg-3 max-lg:text-warn'}`}>{dep.manager?.name ? `Managed by ${dep.manager.name}` : 'No manager'}</span>
                    </span>
                    <span className="shrink-0 text-xs tabular-nums text-fg-3">{count} {count === 1 ? 'person' : 'people'}</span>
                    <ChevronRight className="h-4 w-4 shrink-0 text-fg-3 lg:hidden" aria-hidden="true" />
                  </button>
                </li>
              );
            })}
          </ul>

          {selected && !isPhone && (
            <section className="ws-section overflow-hidden" aria-labelledby="department-name">{detail}</section>
          )}
        </div>
        </>
      )}

      <Modal isOpen={isPhone && Boolean(selected)} onClose={() => setSelectedId(null)} title="Department" variant="sheet">
        <div className="-mx-5 -my-4 flex flex-col">{detail}</div>
      </Modal>

      <Modal isOpen={showCreateModal || Boolean(editing)} onClose={closeForm} title={editing ? 'Edit department' : 'New department'} variant="sheet">
        <form onSubmit={editing ? handleSaveDepartment : handleCreateDepartment} className="space-y-4">
          <label className="block">
            <span className={field}>Name</span>
            <input data-autofocus type="text" required value={newDep.name} onChange={(e) => setNewDep({ ...newDep, name: e.target.value })} className="ws-input w-full" placeholder="Engineering" />
          </label>
          <label className="block">
            <span className={field}>Manager (optional)</span>
            <select value={newDep.managerId} onChange={(e) => setNewDep({ ...newDep, managerId: e.target.value })} className="ws-input w-full">
              <option value="">No manager</option>
              {companyMembers.map((m) => <option key={m.user_id} value={m.user_id}>{personName(m.profiles)}</option>)}
            </select>
            {editing && newDep.managerId && newDep.managerId !== editing.manager_id && !editing.members?.some((m) => m.user_id === newDep.managerId) && (
              <span className="mt-1.5 block text-xs text-fg-3">They move into this department.</span>
            )}
          </label>
          <label className="block">
            <span className={field}>Description (optional)</span>
            <textarea rows={3} value={newDep.description} onChange={(e) => setNewDep({ ...newDep, description: e.target.value })} className="ws-input w-full resize-none" placeholder="What this team looks after" />
          </label>
          <div className="flex flex-wrap justify-end gap-2 pt-2">
            {editing && (
              <button type="button" onClick={handleDeleteDepartment} disabled={actionLoading} className="ws-btn-danger mr-auto"><Trash2 className="h-4 w-4" /> Delete</button>
            )}
            <button type="button" onClick={closeForm} className="ws-btn-secondary">Cancel</button>
            <button type="submit" disabled={actionLoading || !newDep.name.trim()} className="ws-btn-primary">{actionLoading ? <><Spinner className="w-4" /> {editing ? 'Saving…' : 'Creating…'}</> : editing ? 'Save' : 'Create department'}</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
