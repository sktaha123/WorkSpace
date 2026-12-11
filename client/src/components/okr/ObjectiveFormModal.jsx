import React, { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import Modal from '../Modal';
import { okrApi, errorMessage } from '../../services/okrApi';
import { LEVELS, LEVEL_LABELS, STATUS_LABELS, HEALTH, levelsForRole } from '../../utils/okr';

const RANK = { COMPANY: 1, DEPARTMENT: 2, INDIVIDUAL: 3 };

/**
 * Create (objective omitted) or edit. Level, cycle and department are fixed after creation (database rule).
 * `candidateParents` are the cycle's other objectives; only those at a higher level are offered.
 */
export default function ObjectiveFormModal({
  isOpen, onClose, companyId, cycleId, objective = null, role, currentUserId, members, departments, candidateParents = [], onSaved,
}) {
  const editing = Boolean(objective);
  const allowedLevels = levelsForRole(role);
  const [form, setForm] = useState({});
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setForm(objective
      ? { title: objective.title, description: objective.description || '', status: objective.status, owner_id: objective.owner_id || '', parent_id: objective.parent_id || '', health_override: objective.health_override || '' }
      : { level: allowedLevels[allowedLevels.length - 1], title: '', description: '', status: 'DRAFT', owner_id: currentUserId, department_id: '', parent_id: '' });
  // allowedLevels derives from role, which does not change while the modal is open
  }, [isOpen, objective]); // eslint-disable-line react-hooks/exhaustive-deps

  // Convenience only (the server decides): an Employee can only own their own objectives.
  const ownerChoices = role === 'EMPLOYEE' ? members.filter((m) => m.id === currentUserId) : members;
  const level = editing ? objective.level : form.level;
  const parents = candidateParents.filter((o) => o.id !== objective?.id && RANK[o.level] < RANK[level] && o.status !== 'ARCHIVED');

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const body = { title: form.title, description: form.description, status: form.status, owner_id: form.owner_id || undefined, parent_id: form.parent_id || null };
      let res;
      if (editing) {
        body.health_override = form.health_override || null;
        res = await okrApi.updateObjective(companyId, objective.id, body);
      } else {
        body.cycle_id = cycleId;
        body.level = form.level;
        if (form.level === 'DEPARTMENT') body.department_id = form.department_id;
        if (!body.parent_id) delete body.parent_id;
        res = await okrApi.createObjective(companyId, body);
      }
      toast.success(editing ? 'Objective updated.' : 'Objective created.');
      onClose();
      await onSaved(res.objective);
    } catch (err) {
      toast.error(errorMessage(err, 'Could not save the objective.'));
    } finally {
      setBusy(false);
    }
  };

  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value });
  // A different level offers different parents, so a parent chosen earlier may no longer be valid.
  const setLevel = (e) => setForm({ ...form, level: e.target.value, parent_id: '', department_id: '' });

  return (
    <Modal isOpen={isOpen} onClose={onClose} title={editing ? 'Edit objective' : 'New objective'} maxWidth="max-w-xl">
      <form onSubmit={submit} className="space-y-4">
        {!editing && (
          <div>
            <label htmlFor="obj-level" className="block text-xs font-bold text-slate-600 mb-1.5">Level</label>
            <select id="obj-level" className="ws-input w-full" value={form.level || ''} onChange={setLevel}>
              {LEVELS.filter((l) => allowedLevels.includes(l)).map((l) => <option key={l} value={l}>{LEVEL_LABELS[l]}</option>)}
            </select>
          </div>
        )}
        <div>
          <label htmlFor="obj-title" className="block text-xs font-bold text-slate-600 mb-1.5">Objective</label>
          <input id="obj-title" className="ws-input w-full" required maxLength={200} placeholder="What do we want to achieve?" value={form.title || ''} onChange={set('title')} />
        </div>
        <div>
          <label htmlFor="obj-desc" className="block text-xs font-bold text-slate-600 mb-1.5">Description (optional)</label>
          <textarea id="obj-desc" className="ws-input w-full" rows={3} maxLength={2000} value={form.description || ''} onChange={set('description')} />
        </div>
        {!editing && form.level === 'DEPARTMENT' && (
          <div>
            <label htmlFor="obj-dept" className="block text-xs font-bold text-slate-600 mb-1.5">Department</label>
            <select id="obj-dept" className="ws-input w-full" required value={form.department_id || ''} onChange={set('department_id')}>
              <option value="">Select a department</option>
              {departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
            </select>
          </div>
        )}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label htmlFor="obj-owner" className="block text-xs font-bold text-slate-600 mb-1.5">Owner</label>
            <select id="obj-owner" className="ws-input w-full" value={form.owner_id || ''} onChange={set('owner_id')}>
              {ownerChoices.length === 0 && form.owner_id && <option value={form.owner_id}>Loading...</option>}
              {ownerChoices.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="obj-status" className="block text-xs font-bold text-slate-600 mb-1.5">Status</label>
            <select id="obj-status" className="ws-input w-full" value={form.status || 'DRAFT'} onChange={set('status')}>
              {Object.entries(STATUS_LABELS).filter(([k]) => editing || k !== 'ARCHIVED').map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </div>
        </div>
        {level !== 'COMPANY' && (
          <div>
            <label htmlFor="obj-parent" className="block text-xs font-bold text-slate-600 mb-1.5">Supports (optional)</label>
            <select id="obj-parent" className="ws-input w-full" value={form.parent_id || ''} onChange={set('parent_id')}>
              <option value="">No parent objective</option>
              {parents.map((o) => <option key={o.id} value={o.id}>{LEVEL_LABELS[o.level]}: {o.title}</option>)}
            </select>
          </div>
        )}
        {editing && (
          <div>
            <label htmlFor="obj-health" className="block text-xs font-bold text-slate-600 mb-1.5">Health</label>
            <select id="obj-health" className="ws-input w-full" value={form.health_override || ''} onChange={set('health_override')}>
              <option value="">Automatic (from progress and time)</option>
              {Object.entries(HEALTH).map(([k, v]) => <option key={k} value={k}>{v.label} (manual)</option>)}
            </select>
          </div>
        )}
        <div className="flex justify-end gap-2 pt-2">
          <button type="button" className="ws-btn-secondary" onClick={onClose}>Cancel</button>
          <button type="submit" className="ws-btn-primary" disabled={busy}>{busy ? 'Saving...' : editing ? 'Save changes' : 'Create objective'}</button>
        </div>
      </form>
    </Modal>
  );
}
