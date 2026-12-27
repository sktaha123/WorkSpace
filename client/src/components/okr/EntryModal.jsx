import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import Modal from '../Modal';
import { Spinner } from '../Brand';
import { okrApi, errorMessage } from '../../services/okrApi';
import { workToday } from '../../utils/days';
import { formatValue } from '../../utils/okr';

const LABEL = 'mb-1.5 block text-sm font-medium text-fg-2';
const BLANK = { amount: '', note: '', day: '', user_id: '' };

/** Adds an amount to a number: type it and press Add. `members`: given to whoever runs the goal, who may add for others. */
export default function EntryModal({ isOpen, onClose, companyId, keyResult, members = [], onSaved }) {
  const [form, setForm] = useState(BLANK);
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (isOpen) setForm(BLANK); }, [isOpen]);
  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value });

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const amount = Number(form.amount);
      await okrApi.createEntry(companyId, keyResult.id, { amount, note: form.note || undefined, day: form.day || undefined, user_id: form.user_id || undefined });
      toast.success(`${formatValue(keyResult, amount)} added`);
      onClose();
      await onSaved();
    } catch (err) {
      toast.error(errorMessage(err, 'Could not add this. Try again.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} title={`Add to ${keyResult.title}`} maxWidth="max-w-md">
      <form onSubmit={submit} className="space-y-4">
        <div>
          <label htmlFor="en-amount" className={LABEL}>How much{keyResult.unit ? ` (${keyResult.unit})` : ''}</label>
          <input id="en-amount" type="number" inputMode="decimal" step="any" required data-autofocus className="ws-input w-full !text-2xl !font-medium" value={form.amount} onChange={set('amount')} />
        </div>
        <div>
          <label htmlFor="en-note" className={LABEL}>Note (optional)</label>
          <input id="en-note" className="ws-input w-full" maxLength={200} placeholder="Who paid, or the bill number" value={form.note} onChange={set('note')} />
        </div>
        <details>
          <summary className="cursor-pointer py-2 text-sm font-medium text-fg-2">{members.length > 0 ? 'Another day or person' : 'Another day'}</summary>
          <div className="mt-2 grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="en-day" className={LABEL}>Day</label>
              <input id="en-day" type="date" max={workToday()} className="ws-input w-full" value={form.day || workToday()} onChange={set('day')} />
            </div>
            {members.length > 0 && (
              <div>
                <label htmlFor="en-person" className={LABEL}>Who did it</label>
                <select id="en-person" className="ws-input w-full" value={form.user_id} onChange={set('user_id')}>
                  <option value="">Me</option>
                  {members.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
                </select>
              </div>
            )}
          </div>
          <p className="mt-2 text-xs text-fg-3">To correct a mistake, take it back in the list, or add it with a minus.</p>
        </details>
        <div className="flex justify-end gap-2 pt-2">
          <button type="button" className="ws-btn-secondary" onClick={onClose}>Cancel</button>
          <button type="submit" className="ws-btn-primary" disabled={busy}>{busy ? <><Spinner className="w-4" /> Adding…</> : 'Add'}</button>
        </div>
      </form>
    </Modal>
  );
}
