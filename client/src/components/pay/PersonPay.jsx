import { useState } from 'react';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import API from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { useConfirm } from '../../context/confirmStore';
import { addDays, dayText, workToday } from '../../utils/days';
import { monthBy, monthText, paidMoney } from '../../utils/pay';
import { currencyOf } from '../../utils/work';
import { Spinner } from '../Brand';
import Modal from '../Modal';
import Segmented from '../ui/Segmented';
import PayLines from './PayLines';

const KINDS = [{ value: 'PLUS', label: 'Extra' }, { value: 'MINUS', label: 'Take off' }];

function ExtraForm({ month, busy, onSave, onCancel }) {
  const { activeCompany } = useAuth();
  const [kind, setKind] = useState('PLUS');
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const today = workToday();
  // It belongs to the month on the screen.
  const day = today.startsWith(month) ? today : addDays(`${monthBy(month, 1)}-01`, -1);
  const save = (e) => { e.preventDefault(); onSave({ day, amount: kind === 'MINUS' ? -Number(amount) : Number(amount), note }); };
  return (
    <form onSubmit={save} className="space-y-3 rounded-xl bg-surface-2 p-4">
      <Segmented label="What is it" options={KINDS} value={kind} onChange={setKind} className="w-full" />
      <div className="grid grid-cols-[7rem_minmax(0,1fr)] gap-3">
        <input type="number" inputMode="decimal" min="0.01" step="any" required value={amount} onChange={(e) => setAmount(e.target.value)} aria-label={`Amount in ${currencyOf(activeCompany)}`} placeholder={`${currencyOf(activeCompany)} 1000`} className="ws-input" />
        <input value={note} onChange={(e) => setNote(e.target.value)} required maxLength={200} aria-label="What it is for" placeholder={kind === 'PLUS' ? 'Festival bonus' : 'Advance given'} className="ws-input" />
      </div>
      <div className="flex justify-end gap-2">
        <button type="button" onClick={onCancel} className="ws-btn-secondary">Cancel</button>
        <button type="submit" disabled={busy} className="ws-btn-primary">{busy && <Spinner className="w-4" />}Add</button>
      </div>
    </form>
  );
}

/** One person's month, for the owner. */
export default function PersonPay({ path, row, month, over, waiting, onClose, reload }) {
  const { activeCompany } = useAuth();
  const confirm = useConfirm();
  const [adding, setAdding] = useState(false);
  const [busy, setBusy] = useState(false);
  const run = async (request, done) => {
    setBusy(true);
    try {
      await request();
      toast.success(done);
      return true;
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not save it. Try again.');
      return false;
    } finally {
      await reload({ quiet: true }); // also after a refusal: something changed
      setBusy(false);
    }
  };
  const total = paidMoney(activeCompany, row)(row.total);
  const pay = async () => {
    const ok = await confirm({
      title: `Mark ${total} as paid?`,
      message: over ? `It stays as it is now. ${row.name} gets a message, without the amount.` : `${monthText(month)} is not over. Work that is finished later this month will not be added. ${row.name} gets a message, without the amount.`,
      confirmLabel: 'Mark as paid',
    });
    if (ok) run(() => API.post(`${path}/months`, { userId: row.user_id, month, total: row.total }), 'Marked as paid');
  };
  const undo = async () => {
    if (await confirm({ title: 'Not paid after all?', message: 'The month is worked out again with the rules and the work of now.', confirmLabel: 'Open it again' })) run(() => API.delete(`${path}/months/${row.paid.id}`), 'Open again');
  };
  return (
    <Modal isOpen onClose={onClose} title={row.name} variant="sheet">
      <div className="space-y-4">
        <p className="text-sm text-fg-3">{monthText(month)}{row.paid ? `, paid on ${dayText(row.paid.at.slice(0, 10), { day: 'numeric', month: 'long' })}` : over ? '' : ', so far'}</p>
        {waiting > 0 && !row.paid && <p className="text-sm text-warn">{waiting} {waiting === 1 ? 'number' : 'numbers'} in the Daily count still {waiting === 1 ? 'waits' : 'wait'} for a check and {waiting === 1 ? 'is' : 'are'} not in here. <Link to={`/counts?month=${month}`} className="font-medium underline">Look at {waiting === 1 ? 'it' : 'them'}</Link></p>}
        {row.lines.length ? <PayLines row={row} onRemove={row.paid ? null : (line) => run(() => API.delete(`${path}/extras/${line.id}`), 'Removed')} /> : <p className="text-sm text-fg-3">Nothing to pay this month yet.</p>}
        {row.paid ? <button type="button" onClick={undo} disabled={busy} className="ws-btn-secondary w-full">Not paid after all</button> : (
          <>
            {adding ? <ExtraForm month={month} busy={busy} onCancel={() => setAdding(false)} onSave={async (extra) => { if (await run(() => API.post(`${path}/extras`, { ...extra, userId: row.user_id }), 'Added')) setAdding(false); }} />
              : <button type="button" onClick={() => setAdding(true)} className="ws-btn-secondary min-h-12 w-full">Add an extra or an advance</button>}
            {row.lines.length > 0 && !adding && <button type="button" onClick={pay} disabled={busy} className="ws-btn-primary min-h-12 w-full">{busy && <Spinner className="w-4" />}Mark as paid</button>}
            <p className="text-xs text-fg-3">The app works out the amount. You pay it yourself.</p>
          </>
        )}
      </div>
    </Modal>
  );
}
