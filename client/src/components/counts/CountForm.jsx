import { useState } from 'react';
import toast from 'react-hot-toast';
import API from '../../services/api';
import { workToday } from '../../utils/days';
import { Spinner } from '../Brand';
import Modal from '../Modal';

const LABEL = 'block text-xs font-medium text-fg-2';

/** How many of each thing somebody made on a day. `data` is the answer of GET /counts. */
export default function CountForm({ path, data, me, onClose, onSaved }) {
  const { items, own, choices, people, writes_for: others, earliest } = data;
  const [userId, setUserId] = useState(own.length ? me : others[0] || me);
  const [day, setDay] = useState(workToday());
  const [numbers, setNumbers] = useState({});
  const [saving, setSaving] = useState(false);
  const mine = userId === me;
  const list = items.filter((i) => (mine ? own : choices).includes(i.id));
  const lines = list.filter((i) => Number(numbers[i.id]) > 0).map((i) => ({ itemId: i.id, qty: numbers[i.id] }));
  const save = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const { data: saved } = await API.post(path, { userId, day, lines });
      toast.success(saved.checked ? 'Written down' : 'Written down. It counts once it is checked.');
      onSaved(day);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not save it. Try again.');
      setSaving(false);
    }
  };
  return (
    <Modal isOpen onClose={onClose} title="Write down" variant="sheet">
      <form onSubmit={save} className="space-y-4">
        {others.length > 0 && (
          <div className="space-y-1.5">
            <label htmlFor="count-who" className={LABEL}>Who made it?</label>
            <select id="count-who" value={userId} onChange={(e) => { setUserId(e.target.value); setNumbers({}); }} className="ws-input">
              {own.length > 0 && <option value={me}>Me</option>}
              {people.filter((p) => others.includes(p.user_id)).map((p) => <option key={p.user_id} value={p.user_id}>{p.name}</option>)}
            </select>
          </div>
        )}
        <div className="space-y-1.5">
          <label htmlFor="count-day" className={LABEL}>Day</label>
          <input id="count-day" type="date" required min={earliest} max={workToday()} value={day} onChange={(e) => setDay(e.target.value)} className="ws-input" />
        </div>
        <fieldset>
          <legend className={LABEL}>How many?</legend>
          <ul className="mt-1.5 divide-y divide-line border-y border-line">
            {list.map((item) => (
              <li key={item.id} className="flex min-h-14 items-center gap-3 py-2">
                <label htmlFor={`count-${item.id}`} className="min-w-0 flex-1 break-words text-sm text-fg first-letter:uppercase">{item.name}</label>
                <input id={`count-${item.id}`} type="number" inputMode="decimal" min="0.01" step="any" value={numbers[item.id] || ''} onChange={(e) => setNumbers((n) => ({ ...n, [item.id]: e.target.value }))} placeholder="0" className="ws-input !w-28 shrink-0 text-right tabular-nums" />
              </li>
            ))}
          </ul>
        </fieldset>
        <button type="submit" disabled={saving || !lines.length} className="ws-btn-primary min-h-12 w-full">{saving && <Spinner className="w-4" />}Save</button>
      </form>
    </Modal>
  );
}
