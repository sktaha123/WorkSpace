import React, { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import Modal from '../Modal';
import { okrApi, errorMessage } from '../../services/okrApi';
import { LEVELS, LEVEL_LABELS, STATUS_LABELS, HEALTH, levelsForRole } from '../../utils/okr';
import { measureFrom } from '../../utils/measure';
import MeasureFields, { measureBody } from './MeasureFields';
import { Spinner } from '../Brand';

const WHOSE = { COMPANY: 'The whole company', DEPARTMENT: 'A department', INDIVIDUAL: 'One person' };
const BLANK = { type: 'NUMERIC', start_value: 0, target_value: '', unit: '' };
const RANK = { COMPANY: 1, DEPARTMENT: 2, INDIVIDUAL: 3 };

/**
 * Create (objective omitted) or edit. A new goal is measured from the start, because one without a key result stays at 0%.
 * Level, cycle and department are fixed after creation (database rule).
 * `candidateParents` are the cycle's other objectives; only those at a higher level are offered.
 */
export default function ObjectiveFormModal({
  isOpen, onClose, companyId, cycleId, objective = null, role, currentUserId, members, departments, candidateParents = [], onSaved,
}) {
  const editing = Boolean(objective);
  const allowedLevels = levelsForRole(role);
  const [form, setForm] = useState({});
  const [measure, setMeasure] = useState(BLANK);
  const [touched, setTouched] = useState(false); // somebody chose the measure, so the name no longer suggests one
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setMeasure(BLANK);
    setTouched(false);
    setForm(objective
      ? { title: objective.title, description: objective.description || '', status: objective.status, owner_id: objective.owner_id || '', parent_id: objective.parent_id || '', health_override: objective.health_override || '' }
      : { level: ['OWNER', 'ADMIN'].includes(role) ? 'COMPANY' : allowedLevels[allowedLevels.length - 1], title: '', description: '', status: 'ACTIVE', owner_id: currentUserId, department_id: '', parent_id: '' });
  // allowedLevels derives from role, which does not change while the modal is open
  }, [isOpen, objective]); // eslint-disable-line react-hooks/exhaustive-deps

  // Convenience only (the server decides): an Employee can only own their own objectives.
  const ownerChoices = role === 'EMPLOYEE' ? members.filter((m) => m.id === currentUserId) : members;
  const offered = LEVELS.filter((l) => allowedLevels.includes(l) && (l !== 'DEPARTMENT' || departments.length > 0));
  const level = editing ? objective.level : form.level;
  const parents = candidateParents.filter((o) => o.id !== objective?.id && RANK[o.level] < RANK[level] && o.status !== 'ARCHIVED');

  /** The goal exists by now, so a measure that fails must not look like a goal that failed. */
  const saveMeasure = async (goal) => {
    if (measure.type === 'LATER') return true;
    try {
      await okrApi.createKeyResult(companyId, goal.id, { title: form.title, type: measure.type, weight: 1, owner_id: form.owner_id || null, ...measureBody(measure) });
      return true;
    } catch (err) {
      console.error('Could not save the measure:', err);
      return false;
    }
  };

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const body = { title: form.title, description: form.description, status: form.status, owner_id: form.owner_id || undefined, parent_id: form.parent_id || null };
      let res;
      let measured = true;
      if (editing) {
        body.health_override = form.health_override || null;
        res = await okrApi.updateObjective(companyId, objective.id, body);
      } else {
        body.cycle_id = cycleId;
        body.level = form.level;
        if (form.level === 'DEPARTMENT') body.department_id = form.department_id;
        if (!body.parent_id) delete body.parent_id;
        res = await okrApi.createObjective(companyId, body);
        measured = await saveMeasure(res.objective);
      }
      if (measured) toast.success(editing ? 'Goal updated' : 'Goal created');
      else toast.error('The goal is saved, but not how it is measured. Open the goal to add that');
      onClose();
      await onSaved(res.objective);
    } catch (err) {
      toast.error(errorMessage(err, 'Could not save the goal.'));
    } finally {
      setBusy(false);
    }
  };

  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value });
  const setTitle = (e) => {
    const title = e.target.value;
    setForm({ ...form, title });
    if (touched || editing) return;
    const found = measureFrom(title);
    setMeasure(found ? { type: found.type, start_value: 0, target_value: found.target, unit: found.unit } : BLANK);
  };
  // A different level offers different parents, so a parent chosen earlier may no longer be valid.
  const setLevel = (e) => setForm({ ...form, level: e.target.value, parent_id: '', department_id: '' });

  return (
    <Modal isOpen={isOpen} onClose={onClose} title={editing ? 'Edit goal' : 'New goal'} maxWidth="max-w-xl">
      <form onSubmit={submit} className="space-y-4">
        <div>
          <label htmlFor="obj-title" className="block text-sm font-medium text-fg-2 mb-1.5">Goal</label>
          <input id="obj-title" className="ws-input w-full" required maxLength={200} placeholder="Earn ₹1,00,000 this month" value={form.title || ''} onChange={setTitle} />
        </div>
        {!editing && (
          <div>
            <p className="mb-1.5 text-sm font-medium text-fg-2">How will you measure it?</p>
            <MeasureFields value={measure} onChange={(next) => { setMeasure(next); setTouched(true); }} later />
          </div>
        )}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {!editing && (
            <div>
              <label htmlFor="obj-level" className="block text-sm font-medium text-fg-2 mb-1.5">Whose goal is it?</label>
              <select id="obj-level" className="ws-input w-full" value={form.level || ''} onChange={setLevel}>
                {offered.map((l) => <option key={l} value={l}>{WHOSE[l]}</option>)}
              </select>
            </div>
          )}
          <div>
            <label htmlFor="obj-owner" className="block text-sm font-medium text-fg-2 mb-1.5">Owner</label>
            <select id="obj-owner" className="ws-input w-full" value={form.owner_id || ''} onChange={set('owner_id')}>
              {ownerChoices.length === 0 && form.owner_id && <option value={form.owner_id}>Loading...</option>}
              {ownerChoices.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
            </select>
          </div>
        </div>
        {!editing && form.level === 'DEPARTMENT' && (
          <div>
            <label htmlFor="obj-dept" className="block text-sm font-medium text-fg-2 mb-1.5">Department</label>
            <select id="obj-dept" className="ws-input w-full" required value={form.department_id || ''} onChange={set('department_id')}>
              <option value="">Select a department</option>
              {departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
            </select>
          </div>
        )}
        <details open={editing}>
          <summary className="cursor-pointer py-2 text-sm font-medium text-fg-2">More options</summary>
          <div className="mt-2 space-y-4">
            <div>
              <label htmlFor="obj-desc" className="block text-sm font-medium text-fg-2 mb-1.5">Description (optional)</label>
              <textarea id="obj-desc" className="ws-input w-full" rows={3} maxLength={2000} value={form.description || ''} onChange={set('description')} />
            </div>
            <div>
              <label htmlFor="obj-status" className="block text-sm font-medium text-fg-2 mb-1.5">Status</label>
              <select id="obj-status" className="ws-input w-full" value={form.status || 'DRAFT'} onChange={set('status')}>
                {Object.entries(STATUS_LABELS).filter(([k]) => editing || k !== 'ARCHIVED').map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
            </div>
            {level !== 'COMPANY' && (
              <div>
                <label htmlFor="obj-parent" className="block text-sm font-medium text-fg-2 mb-1.5">Supports (optional)</label>
                <select id="obj-parent" className="ws-input w-full" value={form.parent_id || ''} onChange={set('parent_id')}>
                  <option value="">No parent goal</option>
                  {parents.map((o) => <option key={o.id} value={o.id}>{LEVEL_LABELS[o.level]}: {o.title}</option>)}
                </select>
              </div>
            )}
            {editing && (
              <div>
                <label htmlFor="obj-health" className="block text-sm font-medium text-fg-2 mb-1.5">Health</label>
                <select id="obj-health" className="ws-input w-full" value={form.health_override || ''} onChange={set('health_override')}>
                  <option value="">Automatic (from progress and time)</option>
                  {Object.entries(HEALTH).map(([k, v]) => <option key={k} value={k}>{v.label} (manual)</option>)}
                </select>
              </div>
            )}
          </div>
        </details>
        <div className="flex justify-end gap-2 pt-2">
          <button type="button" className="ws-btn-secondary" onClick={onClose}>Cancel</button>
          <button type="submit" className="ws-btn-primary" disabled={busy}>{busy ? <><Spinner className="w-4" /> Saving…</> : editing ? 'Save changes' : 'Create goal'}</button>
        </div>
      </form>
    </Modal>
  );
}
