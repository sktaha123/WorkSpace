import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import API from '../../services/api';
import Modal from '../Modal';
import { Spinner } from '../Brand';
import Segmented from '../ui/Segmented';
import { LEAVE_TYPES, toDays, toFields } from '../../utils/leave';

function DayFields({ idPrefix, value, onChange, placeholder }) {
  return (
    <div className="grid grid-cols-2 gap-3">
      {LEAVE_TYPES.map(({ id, name }) => (
        <div key={id} className="min-w-0">
          <label htmlFor={`${idPrefix}-${id}`} className="mb-1.5 block text-xs font-medium text-fg-2">{name}</label>
          <input
            id={`${idPrefix}-${id}`} type="number" inputMode="numeric" min="0" max="366" step="1" className="ws-input w-full"
            value={value[id]} placeholder={placeholder(id)} onChange={(e) => onChange({ ...value, [id]: e.target.value })}
          />
        </div>
      ))}
    </div>
  );
}

/** A form in a dialog that saves with one request. */
export function SaveModal({ title, onClose, save, onSaved, ready = true, children }) {
  const [saving, setSaving] = useState(false);
  const submit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await save();
      toast.success(res.data.message);
      onSaved();
      onClose();
    } catch (err) {
      console.error('Could not save leave settings:', err);
      toast.error(err.response?.data?.message || 'Could not save. Please try again.');
      setSaving(false);
    }
  };
  return (
    <Modal
      isOpen onClose={onClose} title={title}
      footer={(
        <>
          <button type="button" onClick={onClose} className="ws-btn-secondary">Cancel</button>
          <button type="submit" form="leave-settings" disabled={saving || !ready} className="ws-btn-primary">{saving ? <Spinner className="w-4" /> : 'Save'}</button>
        </>
      )}
    >
      <form id="leave-settings" onSubmit={submit} className="space-y-5">{children}</form>
    </Modal>
  );
}

/** The company's own numbers. Only an Owner opens it. */
export function LeaveRules({ companyId, onClose, onSaved }) {
  const [form, setForm] = useState(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let closed = false;
    API.get(`/companies/${companyId}/attendance/leave-balances`, { noSaved: true })
      .then(({ data }) => {
        if (closed) return;
        setForm({ days: toFields(data.rules?.days), yearStartMonth: data.rules?.yearStartMonth || 1, saturdayOff: Boolean(data.rules?.saturdayOff) });
      })
      .catch((err) => { console.error('Could not load leave rules:', err); if (!closed) setFailed(true); });
    return () => { closed = true; };
  }, [companyId]);

  return (
    <SaveModal
      title="Leave rules" onClose={onClose} onSaved={onSaved} ready={Boolean(form)}
      save={() => API.put(`/companies/${companyId}/attendance/leave-rules`, { ...form, days: toDays(form.days) })}
    >
      {failed && <p role="alert" className="text-sm text-bad">The rules did not load. Close this and try again.</p>}
      {!form && !failed && <p className="flex items-center gap-2 text-sm text-fg-3"><Spinner className="w-4" /> Loading</p>}
      {form && (
        <>
          <div>
            <p className="mb-3 text-sm text-fg-2">Days each person gets in a year. Leave one empty for no limit.</p>
            <DayFields idPrefix="rule" value={form.days} onChange={(days) => setForm({ ...form, days })} placeholder={() => 'No limit'} />
          </div>
          <div>
            <p className="mb-1.5 text-xs font-medium text-fg-2">The year starts on</p>
            <Segmented label="The year starts on" value={form.yearStartMonth} onChange={(yearStartMonth) => setForm({ ...form, yearStartMonth })} options={[{ value: 1, label: '1 January' }, { value: 4, label: '1 April' }]} />
            <p className="mt-1.5 text-xs text-fg-3">Everyone starts again that day. Unused days do not carry over.</p>
          </div>
          <label className="flex cursor-pointer items-start gap-2.5 text-sm text-fg-2">
            <input type="checkbox" checked={form.saturdayOff} onChange={(e) => setForm({ ...form, saturdayOff: e.target.checked })} className="mt-0.5 h-4 w-4 rounded accent-accent" />
            <span>Saturday is a day off<span className="mt-0.5 block text-xs text-fg-3">Days off do not use up leave. Sunday is always one.</span></span>
          </label>
        </>
      )}
    </SaveModal>
  );
}

/** Different numbers for one person, for example someone who joined in the middle of the year. */
export function PersonDays({ companyId, person, rules, onClose, onSaved }) {
  const [days, setDays] = useState(() => toFields(person.own));
  const company = (type) => rules.days[type] ?? 'no limit';
  return (
    <SaveModal
      title={person.name} onClose={onClose} onSaved={onSaved}
      save={() => API.put(`/companies/${companyId}/attendance/leave-allowances/${person.id}`, { days: toDays(days) })}
    >
      <p className="text-sm text-fg-2">Days this person gets in a year. An empty one uses the company&apos;s number.</p>
      <DayFields idPrefix="person" value={days} onChange={setDays} placeholder={(type) => `Company: ${company(type)}`} />
    </SaveModal>
  );
}
