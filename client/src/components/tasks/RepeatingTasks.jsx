import { useCallback, useState } from 'react';
import { ChevronRight } from 'lucide-react';
import toast from 'react-hot-toast';
import API from '../../services/api';
import useLoad from '../../hooks/useLoad';
import { useConfirm } from '../../context/confirmStore';
import { repeatText } from '../../utils/repeat';
import LoadFailed from '../LoadFailed';
import Modal from '../Modal';
import { SkeletonBody } from '../SkeletonLoader';
import ItemsField from '../work/ItemsField';
import useServices from '../../hooks/useServices';
import RepeatFields from './RepeatFields';
import { shortDate } from './taskMeta';

const AREAS = ['tasks', 'company'];
const localToday = () => new Date().toLocaleDateString('en-CA');

function List({ repeats, onOpen }) {
  if (!repeats.length) {
    return <p className="text-sm leading-relaxed text-fg-3">Nothing repeats yet. When you create a task, choose how often it repeats, and the next one appears by itself.</p>;
  }
  return (
    <ul className="-mx-1 divide-y divide-line border-y border-line">
      {repeats.map((repeat) => (
        <li key={repeat.id}>
          <button type="button" onClick={() => onOpen(repeat.id)} className="flex w-full items-center gap-3 px-1 py-3.5 text-left active:bg-surface-2 lg:hover:bg-surface-2">
            <span className="min-w-0 flex-1">
              <span className="block break-words text-sm font-medium text-fg">{repeat.title}</span>
              <span className="mt-0.5 block text-xs text-fg-3">{repeatText(repeat)}, {repeat.assignee?.name || 'nobody'}{repeat.customer ? `, for ${repeat.customer}` : ''}</span>
              <span className={`mt-0.5 block text-xs ${repeat.paused ? 'text-warn' : 'text-fg-3'}`}>{repeat.paused ? 'Paused' : `Next one due ${shortDate(repeat.next_due)}`}</span>
            </span>
            <ChevronRight className="h-4 w-4 shrink-0 text-fg-3" aria-hidden="true" />
          </button>
        </li>
      ))}
    </ul>
  );
}

function Editor({ companyId, repeat, people, saving, onSave, onStop }) {
  const today = localToday();
  const known = people.some((m) => m.user_id === repeat.assigned_to);
  const before = {
    title: repeat.title,
    assignedTo: known ? repeat.assigned_to : '',
    schedule: repeat.frequency === 'WEEK' ? { frequency: 'WEEK', weekdays: repeat.weekdays } : { frequency: 'MONTH' },
    nextDue: repeat.next_due >= today ? repeat.next_due : '',
    items: repeat.items || [],
  };
  const { sees, services } = useServices(companyId);
  const [form, setForm] = useState(before);
  const [touchedDue, setTouchedDue] = useState(false);
  const newSchedule = JSON.stringify(form.schedule) !== JSON.stringify(before.schedule);

  const save = (e) => {
    e.preventDefault();
    const changes = {};
    if (form.title.trim() !== before.title) changes.title = form.title;
    if (form.assignedTo !== before.assignedTo) changes.assignedTo = form.assignedTo;
    if (newSchedule) changes.schedule = form.schedule;
    if (touchedDue && form.nextDue && form.nextDue !== before.nextDue) changes.nextDue = form.nextDue;
    if (JSON.stringify(form.items) !== JSON.stringify(before.items)) changes.items = form.items;
    if (repeat.paused) changes.paused = false;
    onSave(changes);
  };

  return (
    <form onSubmit={save} className="space-y-5">
      <p className="text-sm text-fg-3">
        {repeat.paused ? `Paused.${repeat.assignee && known ? '' : ' Choose someone to do it.'} ` : ''}Changes count for the tasks still to come{repeat.projects?.name ? `, in ${repeat.projects.name}` : ''}.
      </p>
      <div className="space-y-1.5">
        <label htmlFor="repeat-title" className="text-xs font-medium text-fg-2">Task title</label>
        <input id="repeat-title" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} className="ws-input" required />
      </div>
      <div className="space-y-1.5">
        <label htmlFor="repeat-person" className="text-xs font-medium text-fg-2">Assigned to</label>
        <select id="repeat-person" value={form.assignedTo} onChange={(e) => setForm({ ...form, assignedTo: e.target.value })} className="ws-input" required>
          <option value="" disabled>Select...</option>
          {people.map((m) => <option key={m.user_id} value={m.user_id}>{m.profiles?.name || m.profiles?.username}</option>)}
        </select>
      </div>
      {sees && (services.length > 0 || form.items.length > 0) && (
        <div className="space-y-1.5">
          <label htmlFor="repeat-items" className="text-xs font-medium text-fg-2">Price</label>
          <ItemsField id="repeat-items" items={form.items} services={services} onChange={(items) => setForm({ ...form, items })} />
        </div>
      )}
      <RepeatFields id="repeat-often" value={form.schedule} onChange={(schedule) => setForm({ ...form, schedule })} day={repeat.next_due} required />
      <div className="space-y-1.5">
        <label htmlFor="repeat-due" className="text-xs font-medium text-fg-2">Next due date</label>
        <input
          id="repeat-due" type="date" min={today} className="ws-input"
          value={newSchedule && !touchedDue ? '' : form.nextDue}
          onChange={(e) => { setTouchedDue(true); setForm({ ...form, nextDue: e.target.value }); }}
        />
        {((newSchedule && !touchedDue) || !form.nextDue) && <p className="text-xs text-fg-3">Left empty, it follows the days above.</p>}
      </div>
      <button type="submit" disabled={saving} className="ws-btn-primary w-full">{repeat.paused ? 'Save and resume' : 'Save'}</button>
      <div className="flex gap-2 border-t border-line pt-4">
        {!repeat.paused && <button type="button" disabled={saving} onClick={() => onSave({ paused: true })} className="ws-btn-secondary flex-1">Pause</button>}
        <button type="button" disabled={saving} onClick={onStop} className="ws-btn-secondary flex-1 !text-fg-3 hover:!text-bad">Stop repeating</button>
      </div>
    </form>
  );
}

/** Every task that repeats, and what comes next. `people` are those this person may give tasks to. */
export default function RepeatingTasks({ companyId, people, onClose }) {
  const confirm = useConfirm();
  const [repeats, setRepeats] = useState([]);
  const [openId, setOpenId] = useState(null);
  const [saving, setSaving] = useState(false);
  const base = `/companies/${companyId}/tasks/repeats`;
  const load = useCallback(async () => {
    const { data } = await API.get(base);
    return () => setRepeats(data.repeats || []);
  }, [base]);
  const { loading, failed, reload } = useLoad(load, AREAS);
  const open = repeats.find((repeat) => repeat.id === openId) || null;

  const change = async (request, done) => {
    setSaving(true);
    try {
      await request();
      toast.success(done);
      setOpenId(null);
      reload({ quiet: true });
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not save that.');
    } finally {
      setSaving(false);
    }
  };
  const save = (changes) => {
    if (!Object.keys(changes).length) { setOpenId(null); return; }
    change(() => API.patch(`${base}/${open.id}`, changes), changes.paused ? 'Paused' : 'Saved');
  };
  const stop = async () => {
    if (!(await confirm({ title: 'Stop repeating?', message: `No new "${open.title}" will appear. The tasks already made stay.`, confirmLabel: 'Stop repeating', tone: 'danger' }))) return;
    change(() => API.delete(`${base}/${open.id}`), 'It no longer repeats');
  };

  return (
    <Modal isOpen onClose={open ? () => setOpenId(null) : onClose} title={open ? 'Repeating task' : 'Repeating tasks'} variant="sheet">
      {failed ? <LoadFailed onRetry={reload} />
        : loading ? <SkeletonBody rows={3} />
          : open ? <Editor key={open.id} companyId={companyId} repeat={open} people={people} saving={saving} onSave={save} onStop={stop} />
            : <List repeats={repeats} onOpen={setOpenId} />}
    </Modal>
  );
}
