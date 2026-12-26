import React, { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import Modal from '../Modal';
import { okrApi, errorMessage } from '../../services/okrApi';
import { KR_TYPE_LABELS } from '../../utils/okr';
import { measureFrom } from '../../utils/measure';
import MeasureFields, { measureBody } from './MeasureFields';
import { Spinner } from '../Brand';

/** Create (keyResult omitted) or edit. `goal`: { title, owner_id, first }, to start from what the goal already says. The type is fixed after creation; the current value only changes by check-in. */
export default function KeyResultFormModal({ isOpen, onClose, companyId, objectiveId, goal = null, keyResult = null, members, onSaved }) {
  const editing = Boolean(keyResult);
  const [form, setForm] = useState({});
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    const found = goal?.first ? measureFrom(goal.title) : null;
    setForm(keyResult
      ? { title: keyResult.title, type: keyResult.type, start_value: keyResult.start_value, target_value: keyResult.target_value, unit: keyResult.unit || '', weight: keyResult.weight, due_date: keyResult.due_date || '', owner_id: keyResult.owner_id || '' }
      : { title: found ? goal.title : '', type: found?.type || 'NUMERIC', start_value: 0, target_value: found?.target ?? '', unit: found?.unit || '', weight: 1, due_date: '', owner_id: goal?.owner_id || '' });
  // The form starts once per opening: news about the goal must not wipe what somebody is typing.
  }, [isOpen, keyResult]); // eslint-disable-line react-hooks/exhaustive-deps

  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value });

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const body = {
        title: form.title, weight: Number(form.weight), due_date: form.due_date || null,
        owner_id: form.owner_id || null, ...measureBody(form),
      };
      if (editing) await okrApi.updateKeyResult(companyId, keyResult.id, body);
      else await okrApi.createKeyResult(companyId, objectiveId, { ...body, type: form.type });
      toast.success(editing ? 'Key result updated' : 'Key result added');
      onClose();
      await onSaved();
    } catch (err) {
      toast.error(errorMessage(err, 'Could not save the key result.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} title={editing ? 'Edit key result' : 'New key result'} maxWidth="max-w-xl">
      <form onSubmit={submit} className="space-y-4">
        <div>
          <label htmlFor="kr-title" className="block text-sm font-medium text-fg-2 mb-1.5">What are you counting?</label>
          <input id="kr-title" className="ws-input w-full" required maxLength={200} placeholder="Money earned" value={form.title || ''} onChange={set('title')} />
        </div>
        <div>
          <p className="mb-1.5 text-sm font-medium text-fg-2">{editing ? KR_TYPE_LABELS[form.type] : 'How is it measured?'}</p>
          <MeasureFields value={form} onChange={setForm} locked={editing} />
        </div>
        <details>
          <summary className="cursor-pointer py-2 text-sm font-medium text-fg-2">More options</summary>
        <div className="mt-2 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div>
            <label htmlFor="kr-weight" className="block text-sm font-medium text-fg-2 mb-1.5">Weight</label>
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
        <p className="mt-2 text-xs text-fg-3">A higher weight makes this key result count more toward the goal's progress.</p>
        </details>
        <div className="flex justify-end gap-2 pt-2">
          <button type="button" className="ws-btn-secondary" onClick={onClose}>Cancel</button>
          <button type="submit" className="ws-btn-primary" disabled={busy}>{busy ? <><Spinner className="w-4" /> Saving…</> : editing ? 'Save changes' : 'Add key result'}</button>
        </div>
      </form>
    </Modal>
  );
}
