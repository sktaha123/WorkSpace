import React, { useState } from 'react';
import toast from 'react-hot-toast';
import { useConfirm } from '../../context/confirmStore';
import Modal from '../Modal';
import { okrApi, errorMessage } from '../../services/okrApi';
import { formatRange } from '../../utils/okr';
import { Spinner } from '../Brand';

const EMPTY = { name: '', start_date: '', end_date: '' };

/** Owner and Admin: list, create, edit and close cycles. A closed cycle can only be edited by an Owner (server rule). */
export default function CycleModal({ isOpen, onClose, companyId, cycles, onChanged }) {
  const confirm = useConfirm();
  const [editing, setEditing] = useState(null); // null = list view, 'new' or a cycle
  const [form, setForm] = useState(EMPTY);
  const [busy, setBusy] = useState(false);

  const startEdit = (cycle) => {
    setEditing(cycle);
    setForm(cycle === 'new' ? EMPTY : { name: cycle.name, start_date: cycle.start_date, end_date: cycle.end_date });
  };
  const close = () => { setEditing(null); onClose(); };

  const save = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      if (editing === 'new') await okrApi.createCycle(companyId, form);
      else await okrApi.updateCycle(companyId, editing.id, form);
      toast.success(editing === 'new' ? 'Cycle created' : 'Cycle updated');
      setEditing(null);
      await onChanged();
    } catch (err) {
      toast.error(errorMessage(err, 'Could not save the cycle.'));
    } finally {
      setBusy(false);
    }
  };

  const closeCycle = async (cycle) => {
    if (!(await confirm({ title: `Close "${cycle.name}"?`, message: 'After this, only an Owner can change its goals.', confirmLabel: 'Close cycle', tone: 'danger' }))) return;
    try {
      await okrApi.closeCycle(companyId, cycle.id);
      toast.success('Cycle closed');
      await onChanged();
    } catch (err) {
      toast.error(errorMessage(err, 'Could not close the cycle.'));
    }
  };

  return (
    <Modal isOpen={isOpen} onClose={close} title={editing ? (editing === 'new' ? 'New cycle' : 'Edit cycle') : 'Goal cycles'} maxWidth="max-w-lg">
      {editing ? (
        <form onSubmit={save} className="space-y-4">
          <div>
            <label htmlFor="cycle-name" className="block text-sm font-medium text-fg-2 mb-1.5">Name</label>
            <input id="cycle-name" className="ws-input w-full" required maxLength={100} placeholder="2027 Q1" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="cycle-start" className="block text-sm font-medium text-fg-2 mb-1.5">Start date</label>
              <input id="cycle-start" type="date" className="ws-input w-full" required value={form.start_date} onChange={(e) => setForm({ ...form, start_date: e.target.value })} />
            </div>
            <div>
              <label htmlFor="cycle-end" className="block text-sm font-medium text-fg-2 mb-1.5">End date</label>
              <input id="cycle-end" type="date" className="ws-input w-full" required value={form.end_date} min={form.start_date || undefined} onChange={(e) => setForm({ ...form, end_date: e.target.value })} />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" className="ws-btn-secondary" onClick={() => setEditing(null)}>Back</button>
            <button type="submit" className="ws-btn-primary" disabled={busy}>{busy ? <><Spinner className="w-4" /> Saving…</> : 'Save cycle'}</button>
          </div>
        </form>
      ) : (
        <div className="space-y-3">
          {cycles.length === 0 && <p className="text-sm text-fg-3">No cycles yet.</p>}
          {cycles.map((c) => (
            <div key={c.id} className="flex items-center justify-between gap-3 rounded-2xl border border-line p-3">
              <div className="min-w-0">
                <p className="text-sm font-semibold text-fg truncate">{c.name}</p>
                <p className="text-xs text-fg-3">{formatRange(c)}</p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <span className={`ws-badge ${c.status === 'ACTIVE' ? 'ws-badge-green' : 'ws-badge-gray'}`}>{c.status === 'ACTIVE' ? 'Active' : 'Closed'}</span>
                <button type="button" className="ws-btn-secondary" onClick={() => startEdit(c)}>Edit</button>
                {c.status === 'ACTIVE' && <button type="button" className="ws-btn-secondary" onClick={() => closeCycle(c)}>Close</button>}
              </div>
            </div>
          ))}
          <div className="pt-2 flex justify-end">
            <button type="button" className="ws-btn-primary" onClick={() => startEdit('new')}>New cycle</button>
          </div>
        </div>
      )}
    </Modal>
  );
}
