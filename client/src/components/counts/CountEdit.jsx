import { useState } from 'react';
import toast from 'react-hot-toast';
import API from '../../services/api';
import { longDay } from '../../utils/days';
import { formatNumber } from '../../utils/okr';
import { Spinner } from '../Brand';
import Modal from '../Modal';

/** One number: right as it is, another one, or gone. `mine`: they wrote it down for themself. */
export default function CountEdit({ path, count, name, who, mine, onClose, onSaved }) {
  const [qty, setQty] = useState(String(count.qty));
  const [busy, setBusy] = useState(false);
  const run = async (request, done) => {
    setBusy(true);
    try {
      await request();
      toast.success(done);
      onSaved();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not save it. Try again.');
      setBusy(false);
    }
  };
  const same = Number(qty) === count.qty;
  const checks = count.can_check && !count.checked;
  const save = (e) => { e.preventDefault(); run(() => API.patch(`${path}/${count.id}`, { qty }), checks ? 'Checked' : 'Saved'); };
  return (
    <Modal isOpen onClose={onClose} title={<span className="inline-block first-letter:uppercase">{name}</span>} variant="sheet">
      <form onSubmit={save} className="space-y-4">
        <p className="text-sm text-fg-2">{!mine && `${who}, `}{longDay(count.day)}{count.said !== null && `. They wrote ${formatNumber(count.said)}`}</p>
        <div className="space-y-1.5">
          <label htmlFor="count-qty" className="block text-xs font-medium text-fg-2">How many count?</label>
          <input id="count-qty" type="number" inputMode="decimal" min={count.can_check ? 0 : 0.01} step="any" required value={qty} onChange={(e) => setQty(e.target.value)} className="ws-input" />
          {count.can_check && !mine && <p className="text-xs text-fg-3">Leave out what was not good enough. 0 means that none of it counts.</p>}
        </div>
        <button type="submit" disabled={busy || (same && !checks)} className="ws-btn-primary min-h-12 w-full">{busy && <Spinner className="w-4" />}{checks ? (same ? 'This is right' : 'Save and check') : 'Save'}</button>
        {count.can_remove && <button type="button" onClick={() => run(() => API.delete(`${path}/${count.id}`), 'Removed')} disabled={busy} className="ws-btn-secondary w-full !text-fg-3 hover:!text-bad">Remove it</button>}
      </form>
    </Modal>
  );
}
