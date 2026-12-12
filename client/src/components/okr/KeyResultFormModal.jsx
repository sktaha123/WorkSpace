import React, { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import Modal from '../Modal';
import { okrApi, errorMessage } from '../../services/okrApi';
import { KR_TYPE_LABELS } from '../../utils/okr';
import { Spinner } from '../Brand';

/** Create (keyResult omitted) or edit. The type is fixed after creation; the current value only changes by check-in. */
export default function KeyResultFormModal({ isOpen, onClose, companyId, objectiveId, keyResult = null, members, onSaved }) {
  const editing = Boolean(keyResult);
  const [form, setForm] = useState({});
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setForm(keyResult
      ? { title: keyResult.title, type: keyResult.type, start_value: keyResult.start_value, target_value: keyResult.target_value, unit: keyResult.unit || '', weight: keyResult.weight, due_date: keyResult.due_date || '', owner_id: keyResult.owner_id || '' }
      : { title: '', type: 'NUMERIC', start_value: 0, target_value: '', unit: '', weight: 1, due_date: '', owner_id: '' });
  }, [isOpen, keyResult]);

  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value });
  const isBinary = form.type === 'BINARY';
  const isPercent = form.type === 'PERCENT';

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const body = {
        title: form.title, weight: Number(form.weight), due_date: form.due_date || null,
        owner_id: form.owner_id || null,
      };
      if (!isBinary) { body.start_value = Number(form.start_value); body.target_value = Number(form.target_value); }
      if (form.type === 'NUMERIC') body.unit = form.unit;
      if (editing) await okrApi.updateKeyResult(companyId, keyResult.id, body);
      else await okrApi.createKeyResult(companyId, objectiveId, { ...body, type: form.type });
      toast.success(editing ? 'Key result updated.' : 'Key result added.');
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
          <label htmlFor="kr-title" className="block text-xs font-bold text-fg-2 mb-1.5">Key result</label>
          <input id="kr-title" className="ws-input w-full" required maxLength={200} placeholder="How will we measure it?" value={form.title || ''} onChange={set('title')} />
        </div>
        <div>
          <label htmlFor="kr-type" className="block text-xs font-bold text-fg-2 mb-1.5">Type</label>
          <select id="kr-type" className="ws-input w-full" value={form.type || 'NUMERIC'} onChange={set('type')} disabled={editing}>
            {Object.entries(KR_TYPE_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
          {editing && <p className="text-[11px] text-fg-3 mt-1">The type cannot be changed after creation.</p>}
        </div>
        {!isBinary && (
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="kr-start" className="block text-xs font-bold text-fg-2 mb-1.5">Start value</label>
              <input id="kr-start" type="number" step="any" className="ws-input w-full" required min={isPercent ? 0 : undefined} max={isPercent ? 100 : undefined} value={form.start_value ?? ''} onChange={set('start_value')} />
            </div>
            <div>
              <label htmlFor="kr-target" className="block text-xs font-bold text-fg-2 mb-1.5">Target value</label>
              <input id="kr-target" type="number" step="any" className="ws-input w-full" required min={isPercent ? 0 : undefined} max={isPercent ? 100 : undefined} value={form.target_value ?? ''} onChange={set('target_value')} />
            </div>
          </div>
        )}
        {form.type === 'NUMERIC' && (
          <div>
            <label htmlFor="kr-unit" className="block text-xs font-bold text-fg-2 mb-1.5">Unit (optional)</label>
            <input id="kr-unit" className="ws-input w-full" maxLength={20} placeholder="customers, USD, hours" value={form.unit || ''} onChange={set('unit')} />
          </div>
        )}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label htmlFor="kr-weight" className="block text-xs font-bold text-fg-2 mb-1.5">Weight</label>
            <input id="kr-weight" type="number" step="any" min="0.01" max="100" className="ws-input w-full" required value={form.weight ?? 1} onChange={set('weight')} />
          </div>
          <div>
            <label htmlFor="kr-due" className="block text-xs font-bold text-fg-2 mb-1.5">Due date</label>
            <input id="kr-due" type="date" className="ws-input w-full" value={form.due_date || ''} onChange={set('due_date')} />
          </div>
          <div>
            <label htmlFor="kr-owner" className="block text-xs font-bold text-fg-2 mb-1.5">Owner</label>
            <select id="kr-owner" className="ws-input w-full" value={form.owner_id || ''} onChange={set('owner_id')}>
              <option value="">No owner</option>
              {members.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
            </select>
          </div>
        </div>
        <p className="text-[11px] text-fg-3">A higher weight makes this key result count more toward the goal's progress.</p>
        <div className="flex justify-end gap-2 pt-2">
          <button type="button" className="ws-btn-secondary" onClick={onClose}>Cancel</button>
          <button type="submit" className="ws-btn-primary" disabled={busy}>{busy ? <><Spinner className="w-4" /> Saving…</> : editing ? 'Save changes' : 'Add key result'}</button>
        </div>
      </form>
    </Modal>
  );
}
