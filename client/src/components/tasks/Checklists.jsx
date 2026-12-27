import { useCallback, useState } from 'react';
import { ChevronRight, Plus } from 'lucide-react';
import toast from 'react-hot-toast';
import API from '../../services/api';
import useLoad from '../../hooks/useLoad';
import { useAuth } from '../../context/AuthContext';
import { BUSINESSES, WORKPLACES } from '../../utils/levels';
import { READY } from '../../utils/readyChecklists';
import { useConfirm } from '../../context/confirmStore';
import LoadFailed from '../LoadFailed';
import Modal from '../Modal';
import { Spinner } from '../Brand';
import { SkeletonBody } from '../SkeletonLoader';
import StepsEditor from './StepsEditor';

const AREAS = ['tasks'];
const NEW = { id: null, name: '', steps: [], can_change: true };

function Row({ list, onOpen }) {
  return (
    <li>
      <button type="button" onClick={() => onOpen(list)} className="flex w-full items-center gap-3 px-1 py-3.5 text-left active:bg-surface-2 lg:hover:bg-surface-2">
        <span className="min-w-0 flex-1">
          <span className="block break-words text-sm font-medium text-fg">{list.name}</span>
          <span className="mt-0.5 block truncate text-xs text-fg-3">{list.steps.length === 1 ? '1 step' : `${list.steps.length} steps`}: {list.steps.join(', ')}</span>
        </span>
        <ChevronRight className="h-4 w-4 shrink-0 text-fg-3" aria-hidden="true" />
      </button>
    </li>
  );
}

const KINDS = [...BUSINESSES, ...WORKPLACES].filter((k, i, all) => all.findIndex((o) => o.id === k.id) === i && READY.some((r) => r.workplace === k.id));

/** Lists that come with the app. Opening one fills the form, and it becomes theirs when they save it. */
function ReadyOnes({ lists, onOpen }) {
  const { activeCompany } = useAuth();
  const [workplace, setWorkplace] = useState((KINDS.find((k) => k.id === activeCompany?.business) || KINDS.find((k) => k.id === activeCompany?.workplace) || KINDS[0]).id);
  const taken = new Set(lists.map((l) => l.name.toLowerCase()));
  const ready = READY.filter((r) => r.workplace === workplace && !taken.has(r.name.toLowerCase()));
  return (
    <section aria-labelledby="ready-lists" className="space-y-2 pt-2">
      <h3 id="ready-lists" className="ws-h">Ready to use</h3>
      <p className="text-xs text-fg-3">Open one, change what you do differently, and save it.</p>
      <select aria-label="Kind of work" value={workplace} onChange={(e) => setWorkplace(e.target.value)} className="ws-input">
        {KINDS.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
      </select>
      {ready.length > 0
        ? <ul className="-mx-1 divide-y divide-line border-b border-line">{ready.map((r) => <Row key={r.name} list={{ ...NEW, name: r.name, steps: r.steps }} onOpen={onOpen} />)}</ul>
        : <p className="py-3 text-sm text-fg-3">You have all of these already.</p>}
    </section>
  );
}

function List({ lists, onOpen }) {
  return (
    <div className="space-y-5">
      {lists.length === 0 ? (
        <p className="text-sm leading-relaxed text-fg-3">Write the steps of a job once. Then put them on any task, and the person ticks them off while they work.</p>
      ) : (
        <ul className="-mx-1 divide-y divide-line border-y border-line">
          {lists.map((list) => <Row key={list.id} list={list} onOpen={onOpen} />)}
        </ul>
      )}
      <button type="button" onClick={() => onOpen(NEW)} className="ws-btn-primary w-full"><Plus className="h-4 w-4" /> New checklist</button>
      <ReadyOnes lists={lists} onOpen={onOpen} />
    </div>
  );
}

function Editor({ list, saving, onSave, onDelete }) {
  const [form, setForm] = useState({ name: list.name, steps: list.steps });
  if (!list.can_change) {
    return (
      <div className="space-y-4">
        <h3 className="text-2xl font-medium leading-[1.1] tracking-[-0.04em] text-fg">{list.name}</h3>
        <ol className="list-decimal space-y-2 pl-5 text-sm text-fg-2">{list.steps.map((step, i) => <li key={i}>{step}</li>)}</ol>
        <p className="text-sm text-fg-3">Only the person who made it, or a company manager, can change it.</p>
      </div>
    );
  }
  const steps = form.steps.map((s) => s.trim()).filter(Boolean);
  return (
    <form onSubmit={(e) => { e.preventDefault(); onSave({ name: form.name.trim(), steps }); }} className="space-y-5">
      <div className="space-y-1.5">
        <label htmlFor="checklist-name" className="text-xs font-medium text-fg-2">Name</label>
        <input id="checklist-name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} maxLength={80} placeholder="AC service" autoComplete="off" className="ws-input" required data-autofocus={list.id || list.name ? undefined : true} />
      </div>
      <div className="space-y-1.5">
        <label htmlFor="checklist-steps" className="text-xs font-medium text-fg-2">Steps, in order</label>
        <StepsEditor id="checklist-steps" value={form.steps} onChange={(next) => setForm({ ...form, steps: next })} />
      </div>
      {list.id && <p className="text-xs text-fg-3">Tasks that already have it stay as they are.</p>}
      <button type="submit" disabled={saving || !form.name.trim() || !steps.length} className="ws-btn-primary w-full">{saving && <Spinner className="w-4" />}Save</button>
      {list.id && <button type="button" disabled={saving} onClick={onDelete} className="ws-btn-secondary w-full !text-fg-3 hover:!text-bad">Delete checklist</button>}
    </form>
  );
}

/** The company's checklists: write one, change one, delete one (docs/checklists.md). */
export default function Checklists({ companyId, onClose }) {
  const confirm = useConfirm();
  const [lists, setLists] = useState([]);
  const [open, setOpen] = useState(null);
  const [saving, setSaving] = useState(false);
  const base = `/companies/${companyId}/tasks/checklists`;
  const load = useCallback(async () => {
    const { data } = await API.get(base);
    return () => setLists(data.checklists || []);
  }, [base]);
  const { loading, failed, reload } = useLoad(load, AREAS);

  const change = async (request, done) => {
    setSaving(true);
    try {
      await request();
      toast.success(done);
      setOpen(null);
      reload({ quiet: true });
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not save that.');
    } finally {
      setSaving(false);
    }
  };
  const save = (form) => change(() => (open.id ? API.put(`${base}/${open.id}`, form) : API.post(base, form)), 'Checklist saved');
  const remove = async () => {
    if (!(await confirm({ title: 'Delete this checklist?', message: `"${open.name}" can no longer be put on new tasks. Tasks that already have it keep their steps.`, confirmLabel: 'Delete', tone: 'danger' }))) return;
    change(() => API.delete(`${base}/${open.id}`), 'Checklist deleted');
  };

  return (
    <Modal isOpen onClose={open ? () => setOpen(null) : onClose} title={open ? (open.id ? 'Checklist' : 'New checklist') : 'Checklists'} variant="sheet">
      {failed ? <LoadFailed onRetry={reload} />
        : loading ? <SkeletonBody rows={3} />
          : open ? <Editor key={open.id || 'new'} list={open} saving={saving} onSave={save} onDelete={remove} />
            : <List lists={lists} onOpen={setOpen} />}
    </Modal>
  );
}
