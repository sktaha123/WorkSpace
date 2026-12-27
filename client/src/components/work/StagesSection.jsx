import { useState } from 'react';
import { Plus } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import useUnsaved from '../../hooks/useUnsaved';
import { KINDS, stagesOf } from '../../utils/work';
import { Spinner } from '../Brand';
import { SettingsSection } from '../settings/SettingsLayout';
import RowTools from './RowTools';

const ABOUT = {
  TODO: 'The work is waiting.',
  IN_PROGRESS: 'Someone is working on it.',
  REVIEW: 'Whoever approves work looks at it. There is always one.',
  COMPLETED: 'Approved. It counts for goals and reports.',
};
const MOST = 12;
const formOf = (company) => stagesOf(company).map(({ id, title, kind }) => ({ id, name: title, kind }));

/** The steps a task goes through, in the company's own words (docs/work-setup.md). */
export default function StagesSection({ onSave, saving }) {
  const { activeCompany } = useAuth();
  const saved = formOf(activeCompany);
  const [form, setForm] = useState(saved);
  const changed = JSON.stringify(form) !== JSON.stringify(saved);
  useUnsaved(changed);

  const rename = (id, name) => setForm(form.map((s) => (s.id === id ? { ...s, name } : s)));
  const add = (kind) => {
    const id = crypto.randomUUID();
    const after = form.findLastIndex((s) => s.kind === kind) + 1;
    setForm([...form.slice(0, after), { id, name: '', kind }, ...form.slice(after)]);
    requestAnimationFrame(() => document.getElementById(`stage-${id}`)?.focus());
  };
  const move = (id, by) => {
    const next = [...form];
    const at = next.findIndex((s) => s.id === id);
    [next[at], next[at + by]] = [next[at + by], next[at]];
    setForm(next);
  };
  const save = async (stages) => { const company = await onSave({ stages }, 'Steps saved'); if (company) setForm(formOf(company)); };

  return (
    <SettingsSection
      id="steps" title="Work steps" description="Name the steps your work goes through. Tasks at a step you remove go to the first one of the same part."
      footer={(
        <>
          {activeCompany.stages && <button type="button" onClick={() => save(null)} disabled={saving} className="ws-btn-secondary">Back to the usual four</button>}
          <button type="button" onClick={() => save(form)} disabled={saving || !changed || form.some((s) => !s.name.trim())} className="ws-btn-primary">{saving && <Spinner className="w-4" />}Save steps</button>
        </>
      )}
    >
      {KINDS.map((kind) => {
        const rows = form.filter((s) => s.kind === kind.id);
        return (
          <div key={kind.id} role="group" aria-label={kind.name} className="px-4 py-4 sm:px-5">
            <h3 className="flex items-center gap-2 text-sm font-medium text-fg"><span className={`h-2 w-2 rounded-[3px] ${kind.bar}`} aria-hidden="true" />{kind.name}</h3>
            <p className="mt-0.5 text-xs text-fg-3">{ABOUT[kind.id]}</p>
            <ul className="mt-3 space-y-2">
              {rows.map((stage, i) => (
                <li key={stage.id} className="flex items-center gap-1">
                  <input id={`stage-${stage.id}`} value={stage.name} onChange={(e) => rename(stage.id, e.target.value)} maxLength={30} aria-label={`Step ${i + 1} of ${kind.name}`} placeholder="Name of the step" className="ws-input min-w-0 flex-1" />
                  {kind.id !== 'REVIEW' && <RowTools name={stage.name || 'this step'} first={i === 0} last={i === rows.length - 1} keep={rows.length === 1} onMove={(by) => move(stage.id, by)} onRemove={() => setForm(form.filter((s) => s.id !== stage.id))} />}
                </li>
              ))}
            </ul>
            {kind.id !== 'REVIEW' && form.length < MOST && <button type="button" onClick={() => add(kind.id)} className="mt-1 inline-flex min-h-11 items-center gap-1.5 text-sm font-medium text-fg-2 hover:text-fg"><Plus className="h-4 w-4" /> Add a step</button>}
          </div>
        );
      })}
    </SettingsSection>
  );
}
