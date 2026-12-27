import React, { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import Modal from '../Modal';
import { okrApi, errorMessage } from '../../services/okrApi';
import { sourceLabel } from '../../utils/okr';
import { measureFrom } from '../../utils/measure';
import { NEW_NUMBER, numberBody, numberOf } from './goalForm';
import NumberFields from './NumberFields';
import { Spinner } from '../Brand';

/** Adds a number to a goal, or changes one. What it counts is fixed after creation. `goal`: the goal, to start from what it already says. */
export default function NumberFormModal({ isOpen, onClose, companyId, goal, keyResult = null, members, onSaved }) {
  const editing = Boolean(keyResult);
  const [form, setForm] = useState({});
  const [number, setNumber] = useState(NEW_NUMBER);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    const first = !keyResult && goal.keyResults.length === 0;
    const found = first ? measureFrom(goal.title) : null;
    setNumber(keyResult ? numberOf(keyResult) : found ? { ...NEW_NUMBER, source: found.type === 'PERCENT' ? 'CHECKIN' : 'ENTRIES', target_value: found.target, unit: found.type === 'PERCENT' ? '%' : found.unit } : NEW_NUMBER);
    setForm(keyResult
      ? { title: keyResult.title, weight: keyResult.weight, due_date: keyResult.due_date || '', owner_id: keyResult.owner_id || '' }
      : { title: first ? goal.title : '', weight: 1, due_date: '', owner_id: goal.owner_id || '' });
  // The form starts once per opening: news about the goal must not wipe what somebody is typing.
  }, [isOpen, keyResult]); // eslint-disable-line react-hooks/exhaustive-deps

  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value });

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const body = {
        title: form.title, weight: Number(form.weight), due_date: form.due_date || null,
        owner_id: form.owner_id || null,
      };
      const measure = numberBody(number);
      if (editing) {
        if (measure.aim !== 'REACH') delete measure.start_value; // a level to keep has no start
        if (keyResult.type === 'PERCENT') delete measure.unit;
        await okrApi.updateKeyResult(companyId, keyResult.id, { ...body, ...measure });
      } else await okrApi.createKeyResult(companyId, goal.id, { ...body, ...measure });
      toast.success(editing ? 'Saved' : 'Number added');
      onClose();
      await onSaved();
    } catch (err) {
      toast.error(errorMessage(err, 'Could not save this number.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} title={editing ? 'Change the number' : 'Add a number'} maxWidth="max-w-xl">
      <form onSubmit={submit} className="space-y-4">
        <div>
          <label htmlFor="kr-title" className="block text-sm font-medium text-fg-2 mb-1.5">What is it called?</label>
          <input id="kr-title" className="ws-input w-full" required maxLength={200} placeholder="Money earned" value={form.title || ''} onChange={set('title')} />
        </div>
        {editing && <p className="text-xs text-fg-3">{sourceLabel(keyResult)}.</p>}
        <NumberFields value={number} onChange={setNumber} companyId={companyId} about={goal} locked={editing} />
        <details>
          <summary className="cursor-pointer py-2 text-sm font-medium text-fg-2">More options</summary>
        <div className="mt-2 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div>
            <label htmlFor="kr-weight" className="block text-sm font-medium text-fg-2 mb-1.5">Counts how much</label>
            <input id="kr-weight" type="number" step="any" min="0.01" max="100" className="ws-input w-full" required value={form.weight ?? 1} onChange={set('weight')} />
          </div>
          <div>
            <label htmlFor="kr-due" className="block text-sm font-medium text-fg-2 mb-1.5">Due date</label>
            <input id="kr-due" type="date" className="ws-input w-full" value={form.due_date || ''} onChange={set('due_date')} />
          </div>
          <div>
            <label htmlFor="kr-owner" className="block text-sm font-medium text-fg-2 mb-1.5">Owner</label>
            <select id="kr-owner" className="ws-input w-full" value={form.owner_id || ''} onChange={set('owner_id')}>
              <option value="">No owner</option>
              {members.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
            </select>
          </div>
        </div>
        <p className="mt-2 text-xs text-fg-3">When a goal has several numbers, one that counts 2 matters twice as much as one that counts 1.</p>
        </details>
        <div className="flex justify-end gap-2 pt-2">
          <button type="button" className="ws-btn-secondary" onClick={onClose}>Cancel</button>
          <button type="submit" className="ws-btn-primary" disabled={busy}>{busy ? <><Spinner className="w-4" /> Saving…</> : editing ? 'Save changes' : 'Add number'}</button>
        </div>
      </form>
    </Modal>
  );
}
