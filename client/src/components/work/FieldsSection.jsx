import { useState } from 'react';
import { Plus } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import useUnsaved from '../../hooks/useUnsaved';
import { FIELD_TYPES } from '../../utils/work';
import { Spinner } from '../Brand';
import { SettingsSection } from '../settings/SettingsLayout';
import RowTools from './RowTools';

const MOST = 10;
const LABEL = 'block text-xs font-medium text-fg-2';
const formOf = (company) => (company.task_fields || []).map((f) => ({ ...f, options: (f.options || []).join('\n') }));
const bodyOf = (form) => form.map(({ options, ...f }) => ({ ...f, ...(f.type === 'CHOICE' && { options: options.split('\n').map((o) => o.trim()).filter(Boolean) }) }));

/** Extra things to fill in on a task (docs/work-setup.md). */
export default function FieldsSection({ onSave, saving }) {
  const { activeCompany } = useAuth();
  const saved = formOf(activeCompany);
  const [form, setForm] = useState(saved);
  const changed = JSON.stringify(form) !== JSON.stringify(saved);
  useUnsaved(changed);

  const set = (id, more) => setForm(form.map((f) => (f.id === id ? { ...f, ...more } : f)));
  const add = () => {
    const id = crypto.randomUUID();
    setForm([...form, { id, name: '', type: 'TEXT', required: false, options: '' }]);
    requestAnimationFrame(() => document.getElementById(`field-${id}`)?.focus());
  };
  const move = (at, by) => { const next = [...form]; [next[at], next[at + by]] = [next[at + by], next[at]]; setForm(next); };
  const save = async () => { const company = await onSave({ taskFields: bodyOf(form) }, 'Details saved'); if (company) setForm(formOf(company)); };

  return (
    <SettingsSection
      id="details" title="Task details" description="Things you want to know about every task, such as a car number, a size or a floor."
      footer={<button type="button" onClick={save} disabled={saving || !changed || form.some((f) => !f.name.trim())} className="ws-btn-primary">{saving && <Spinner className="w-4" />}Save details</button>}
    >
      {form.length > 0 && (
        <ul className="divide-y divide-line">
          {form.map((field, i) => (
            <li key={field.id} className="space-y-3 px-4 py-4 sm:px-5">
              <div className="flex items-end gap-1">
                <div className="min-w-0 flex-1 space-y-1.5">
                  <label htmlFor={`field-${field.id}`} className={LABEL}>Name</label>
                  <input id={`field-${field.id}`} value={field.name} onChange={(e) => set(field.id, { name: e.target.value })} maxLength={30} placeholder="Car number" className="ws-input" />
                </div>
                <RowTools name={field.name || 'this detail'} first={i === 0} last={i === form.length - 1} onMove={(by) => move(i, by)} onRemove={() => setForm(form.filter((f) => f.id !== field.id))} />
              </div>
              <div className="space-y-1.5">
                <label htmlFor={`type-${field.id}`} className={LABEL}>What people fill in</label>
                <select id={`type-${field.id}`} value={field.type} onChange={(e) => set(field.id, { type: e.target.value })} className="ws-input">
                  {FIELD_TYPES.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
                </select>
              </div>
              {field.type === 'CHOICE' && (
                <div className="space-y-1.5">
                  <label htmlFor={`options-${field.id}`} className={LABEL}>The choices, one on each line</label>
                  <textarea id={`options-${field.id}`} rows={3} value={field.options} onChange={(e) => set(field.id, { options: e.target.value })} placeholder={'Small\nLarge'} className="ws-input resize-none" />
                </div>
              )}
              <label className="flex min-h-11 cursor-pointer items-center gap-3">
                <span className="min-w-0 flex-1"><span className="block text-sm font-medium text-fg">Must be filled in</span><span className="block text-xs text-fg-3">The work cannot be sent before that.</span></span>
                <input type="checkbox" checked={field.required} onChange={(e) => set(field.id, { required: e.target.checked })} className="h-5 w-5 shrink-0 accent-accent" />
              </label>
            </li>
          ))}
        </ul>
      )}
      <div className="px-4 py-3 sm:px-5">
        {form.length < MOST ? <button type="button" onClick={add} className="inline-flex min-h-11 items-center gap-1.5 text-sm font-medium text-fg-2 hover:text-fg"><Plus className="h-4 w-4" /> Add a detail</button> : <p className="text-sm text-fg-3">Ten details is the most.</p>}
        {form.length < saved.length && <p className="mt-1 text-xs text-fg-3">What was filled in stays with old tasks, but is no longer shown.</p>}
      </div>
    </SettingsSection>
  );
}
