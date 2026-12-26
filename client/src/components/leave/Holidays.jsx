import { useState } from 'react';
import { Plus, X } from 'lucide-react';
import toast from 'react-hot-toast';
import API from '../../services/api';
import { useConfirm } from '../../context/confirmStore';
import { dayText } from '../../utils/days';
import { inRuns, suggested } from '../../utils/holidays';
import { Spinner } from '../Brand';
import EmptyState from '../EmptyState';
import { SaveModal } from './LeaveSettings';

const FIRST = 5;
const EMPTY = { name: '', day: '', lastDay: '' };
const text = (day) => dayText(day, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
const when = ({ from, to }) => (from === to ? text(from) : `${text(from)} to ${text(to)}`);

function AddHoliday({ companyId, holidays, today, onClose, onSaved }) {
  const [form, setForm] = useState(EMPTY);
  const set = (value) => setForm({ ...form, ...value });
  const known = suggested(holidays, today);
  return (
    <SaveModal title="Add a holiday" onClose={onClose} onSaved={onSaved} save={() => API.post(`/companies/${companyId}/attendance/holidays`, form)}>
      {known.length > 0 && (
        <div>
          <p className="mb-2 text-xs font-medium text-fg-2">Coming up</p>
          <div className="flex flex-wrap gap-2">
            {known.map(({ name, day }) => (
              <button key={name} type="button" aria-pressed={form.name === name && form.day === day} onClick={() => setForm({ name, day, lastDay: '' })} className={`ws-btn-secondary ${form.name === name && form.day === day ? '!border-fg' : ''}`}>
                {name} <span className="font-normal text-fg-3">{dayText(day, { day: 'numeric', month: 'short' })}</span>
              </button>
            ))}
          </div>
        </div>
      )}
      <div>
        <label htmlFor="holiday-name" className="mb-1.5 block text-xs font-medium text-fg-2">Name</label>
        <input id="holiday-name" value={form.name} onChange={(e) => set({ name: e.target.value })} maxLength={60} required placeholder="Diwali" className="ws-input w-full" />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div className="min-w-0">
          <label htmlFor="holiday-day" className="mb-1.5 block text-xs font-medium text-fg-2">Day</label>
          <input id="holiday-day" type="date" value={form.day} onChange={(e) => set({ day: e.target.value })} required className="ws-input w-full" />
        </div>
        <div className="min-w-0">
          <label htmlFor="holiday-last" className="mb-1.5 block text-xs font-medium text-fg-2">Last day, if longer</label>
          <input id="holiday-last" type="date" value={form.lastDay} min={form.day || undefined} onChange={(e) => set({ lastDay: e.target.value })} className="ws-input w-full" />
        </div>
      </div>
    </SaveModal>
  );
}

/** The days the company is closed (docs/holidays.md): what is coming, and earlier ones on request. An Owner changes them. */
export default function Holidays({ companyId, holidays, today, isOwner, onChanged }) {
  const confirm = useConfirm();
  const [adding, setAdding] = useState(false);
  const [all, setAll] = useState(false);
  const [removing, setRemoving] = useState(null);

  const runs = inRuns(holidays);
  const coming = runs.filter((h) => h.to >= today);
  const earlier = runs.filter((h) => h.to < today).reverse();
  if (!isOwner && !runs.length) return null;
  const shown = all ? [...coming, ...earlier] : coming.slice(0, FIRST);
  const hidden = runs.length - shown.length;

  const remove = async (holiday) => {
    if (!(await confirm({ title: `Remove ${holiday.name}?`, message: `${when(holiday)} ${holiday.from === holiday.to ? 'is a working day again, and counts' : 'are working days again, and count'} as leave for whoever is away.`, confirmLabel: 'Remove', tone: 'danger' }))) return;
    setRemoving(holiday.from);
    try {
      const { data } = await API.delete(`/companies/${companyId}/attendance/holidays`, { params: { from: holiday.from, to: holiday.to } });
      toast.success(data.message);
    } catch (err) {
      console.error('Could not remove the holiday:', err);
      toast.error(err.response?.data?.message || 'Could not remove the holiday.');
    }
    await onChanged();
    setRemoving(null);
  };

  return (
    <section className="ws-section overflow-hidden" aria-labelledby="holidays">
      <div className="flex items-center justify-between gap-3 border-b border-line px-4 py-2.5 sm:px-5">
        <h2 id="holidays" className="text-sm font-semibold text-fg">Days the company is closed</h2>
        {isOwner && <button type="button" onClick={() => setAdding(true)} className="ws-btn-secondary"><Plus className="h-4 w-4" aria-hidden="true" /> Add holiday</button>}
      </div>
      {runs.length === 0 && <EmptyState small scene="calendar" title="Mark the days your company is closed. They use up no leave, and nobody counts as missing." />}
      {runs.length > 0 && shown.length === 0 && <p className="px-4 py-4 text-sm text-fg-3 sm:px-5">No holiday is coming up.</p>}
      {shown.length > 0 && (
        <ul className="divide-y divide-line">
          {shown.map((h) => (
            <li key={h.from} className="flex min-h-14 items-center gap-3 px-4 py-2.5 sm:px-5">
              <span className="min-w-0 flex-1">
                <span className={`block break-words text-sm ${h.to < today ? 'text-fg-3' : 'text-fg'}`}>{h.name}</span>
                <span className="block text-xs text-fg-3">{h.from <= today && today <= h.to ? 'Today' : when(h)}</span>
              </span>
              {isOwner && (
                <button type="button" onClick={() => remove(h)} disabled={removing !== null} className="-mr-3 flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-fg-3 hover:text-bad disabled:opacity-45" aria-label={`Remove ${h.name}, ${when(h)}`}>
                  {removing === h.from ? <Spinner className="w-4" /> : <X className="h-4 w-4" aria-hidden="true" />}
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      {(hidden > 0 || all) && (
        <button type="button" onClick={() => setAll(!all)} className="w-full border-t border-line px-4 py-3 text-left text-sm font-medium text-fg-2 hover:text-fg sm:px-5">
          {all ? 'Show fewer' : coming.length > FIRST ? `Show ${hidden} more` : 'Show earlier ones'}
        </button>
      )}
      {adding && <AddHoliday companyId={companyId} holidays={holidays} today={today} onClose={() => setAdding(false)} onSaved={onChanged} />}
    </section>
  );
}
