import { useEffect, useState } from 'react';
import API from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { WORKPLACES } from '../../utils/levels';
import { READY } from '../../utils/readyChecklists';
import StepsEditor from './StepsEditor';

const LABEL = 'block text-xs font-medium text-fg-2';
const same = (a, b) => a.length === b.length && a.every((s, i) => s === b[i]);

function Tick({ checked, onChange, label, hint }) {
  return (
    <label className="flex min-h-12 cursor-pointer items-center gap-3 py-2">
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-medium text-fg">{label}</span>
        <span className="block text-xs text-fg-3">{hint}</span>
      </span>
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="h-5 w-5 shrink-0 accent-accent" />
    </label>
  );
}

/** The steps of a new task: from a saved checklist, or written here and kept as one if wanted (docs/checklists.md). */
export default function NewSteps({ id, companyId, value, onChange }) {
  const { activeCompany } = useAuth();
  const [lists, setLists] = useState([]);
  const [listId, setListId] = useState('');
  useEffect(() => {
    let cancelled = false;
    // Without the saved ones, steps can still be written.
    API.get(`/companies/${companyId}/tasks/checklists`).then(({ data }) => { if (!cancelled) setLists(data.checklists || []); }).catch((err) => console.error('Load checklists:', err));
    return () => { cancelled = true; };
  }, [companyId]);

  const written = value.steps.map((s) => s.trim()).filter(Boolean);
  // The ones that come with the app: only for this kind of work, and not those the company has made its own.
  const workplace = WORKPLACES.find((w) => w.id === activeCompany?.workplace);
  const ready = READY.filter((r) => workplace?.id === r.workplace && !lists.some((l) => l.name.toLowerCase() === r.name.toLowerCase()))
    .map((r) => ({ id: `ready:${r.name}`, name: r.name, steps: r.steps }));
  const all = [...lists, ...ready];
  const known = all.some((l) => same(l.steps, written));
  const choose = (next) => {
    setListId(next);
    onChange({ steps: all.find((l) => l.id === next)?.steps || [], keepSteps: false });
  };

  return (
    <div className="space-y-2">
      <label htmlFor={all.length ? `${id}-list` : id} className={LABEL}>Steps to tick off <span className="font-normal text-fg-3">(optional)</span></label>
      {all.length > 0 && (
        <select id={`${id}-list`} value={listId} onChange={(e) => choose(e.target.value)} className="ws-input">
          <option value="">Choose a checklist, or write below</option>
          {lists.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
          {ready.length > 0 && <optgroup label="Ready to use">{ready.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}</optgroup>}
        </select>
      )}
      <StepsEditor id={id} value={value.steps} onChange={(steps) => onChange({ steps })} />
      {written.length > 0 && (
        <div className="divide-y divide-line">
          <Tick checked={value.mustTick} onChange={(mustTick) => onChange({ mustTick })} label="All steps must be ticked" hint="The work cannot be sent before that." />
          {!known && <Tick checked={value.keepSteps} onChange={(keepSteps) => onChange({ keepSteps })} label="Save for next time" hint="As a checklist with the name of this task." />}
        </div>
      )}
    </div>
  );
}
