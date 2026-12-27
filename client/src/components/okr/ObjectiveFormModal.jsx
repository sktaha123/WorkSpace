import React, { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import Modal from '../Modal';
import { okrApi, errorMessage } from '../../services/okrApi';
import { LEVELS, LEVEL_LABELS, STATUS_LABELS, HEALTH, isPast, levelsForRole } from '../../utils/okr';
import { measureFrom } from '../../utils/measure';
import { NEW_NUMBER, numberBody, sharesBody, timeBody, timeOf } from './goalForm';
import NumberFields from './NumberFields';
import ShareFields from './ShareFields';
import TimeFields from './TimeFields';
import { Spinner } from '../Brand';

const WHOSE = { COMPANY: 'The whole company', DEPARTMENT: 'A department', INDIVIDUAL: 'One person' };
const SPLIT = ['ENTRIES', 'TASKS_DONE', 'SALES'];
const RANK = { COMPANY: 1, DEPARTMENT: 2, INDIVIDUAL: 3 };

/**
 * Create (objective omitted) or edit. A new goal has its number from the start: what it is measured by, when it runs and,
 * if they like, whose part is how much. The number itself is changed with NumberFormModal. Level and department are fixed
 * after creation (database rule). `candidateParents`: other goals; only running ones at a higher level are offered.
 */
export default function ObjectiveFormModal({
  isOpen, onClose, companyId, objective = null, role, currentUserId, members, departments, candidateParents = [], onSaved,
}) {
  const editing = Boolean(objective);
  const allowedLevels = levelsForRole(role);
  const [form, setForm] = useState({});
  const [measure, setMeasure] = useState(NEW_NUMBER);
  const [time, setTime] = useState(timeOf(null));
  const [shares, setShares] = useState({});
  const [splitting, setSplitting] = useState(false);
  const [touched, setTouched] = useState(false); // somebody chose the measure, so the name no longer suggests one
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setMeasure(NEW_NUMBER);
    setTime(objective ? timeOf(objective) : { ...timeOf(null), repeats: 'MONTH' });
    setShares({});
    setSplitting(false);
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
  const parents = candidateParents.filter((o) => o.id !== objective?.id && RANK[o.level] < RANK[level] && !isPast(o));
  const canSplit = !editing && SPLIT.includes(measure.source) && level !== 'INDIVIDUAL';
  const team = level === 'DEPARTMENT' ? members.filter((m) => m.department_id === form.department_id) : members;

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const body = { title: form.title, description: form.description, status: form.status, owner_id: form.owner_id || undefined, parent_id: form.parent_id || null };
      let res;
      if (editing) {
        body.health_override = form.health_override || null;
        const changed = timeBody(time);
        if (JSON.stringify(changed) !== JSON.stringify(timeBody(timeOf(objective)))) Object.assign(body, changed);
        res = await okrApi.updateObjective(companyId, objective.id, body);
      } else {
        Object.assign(body, timeBody(time), { measure: numberBody(measure) });
        if (measure.source === 'ENTRIES' && Number(measure.so_far)) body.so_far = Number(measure.so_far);
        if (canSplit && splitting) body.shares = sharesBody(shares);
        body.level = form.level;
        if (form.level === 'DEPARTMENT') body.department_id = form.department_id;
        if (!body.parent_id) delete body.parent_id;
        res = await okrApi.createObjective(companyId, body);
      }
      toast.success(editing ? 'Goal updated' : measure.source === 'WORK' ? 'Goal created. Now choose it on the projects and tasks that belong to it' : 'Goal created');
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
    setMeasure(found ? { ...NEW_NUMBER, source: found.type === 'PERCENT' ? 'CHECKIN' : 'ENTRIES', target_value: found.target, unit: found.type === 'PERCENT' ? '%' : found.unit } : NEW_NUMBER);
  };
  // A different level offers different parents, so a parent chosen earlier may no longer be valid.
  const setLevel = (e) => { setForm({ ...form, level: e.target.value, parent_id: '', department_id: '' }); setShares({}); };

  return (
    <Modal isOpen={isOpen} onClose={onClose} title={editing ? 'Edit goal' : 'New goal'} maxWidth="max-w-xl">
      <form onSubmit={submit} className="space-y-4">
        <div>
          <label htmlFor="obj-title" className="block text-sm font-medium text-fg-2 mb-1.5">Goal</label>
          <input id="obj-title" className="ws-input w-full" required maxLength={200} placeholder="Monthly sales" value={form.title || ''} onChange={setTitle} />
        </div>
        {!editing && (
          <NumberFields value={measure} onChange={(next) => {
            // Something to finish is done once. The others usually start again every month.
            if ((next.kind === 'FINISH') !== (measure.kind === 'FINISH')) setTime({ ...time, repeats: next.kind === 'FINISH' ? '' : 'MONTH' });
            setMeasure(next);
            setTouched(true);
          }} companyId={companyId} about={{ level: form.level, department_id: form.department_id, owner_id: form.owner_id }} fresh />
        )}
        <TimeFields value={time} onChange={setTime} />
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
        {canSplit && (
          <div>
            <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm font-medium text-fg-2">
              <input type="checkbox" checked={splitting} onChange={() => setSplitting(!splitting)} className="h-5 w-5 accent-accent" /> Split it between people
            </label>
            {splitting && (team.length > 0
              ? <ShareFields value={shares} onChange={setShares} members={team} total={measure.target_value} number={{ type: 'NUMERIC', unit: measure.source === 'ENTRIES' ? measure.unit : '' }} />
              : <p className="text-xs text-fg-3">{level === 'DEPARTMENT' && !form.department_id ? 'Choose the department first.' : 'Nobody is here yet.'}</p>)}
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
                <label htmlFor="obj-health" className="block text-sm font-medium text-fg-2 mb-1.5">How it is going</label>
                <select id="obj-health" className="ws-input w-full" value={form.health_override || ''} onChange={set('health_override')}>
                  <option value="">Worked out by the app</option>
                  {Object.entries(HEALTH).map(([k, v]) => <option key={k} value={k}>{v.label} (set by you)</option>)}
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
