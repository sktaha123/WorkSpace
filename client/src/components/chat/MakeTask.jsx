import { useState } from 'react';
import toast from 'react-hot-toast';
import API from '../../services/api';
import Modal from '../Modal';
import { Spinner } from '../Brand';
import { CameraIcon } from '../Icons';
import { NEW_TASK_PERMISSIONS } from '../tasks/taskMeta';
import { WORKPLACES, workplaceOf } from '../../utils/levels';
import { taskFromMessage, TITLE_MAX } from '../../utils/messageTask';
import { sentPreview } from '../../services/chatMemory';
import DueDay from '../tasks/DueDay';

const LABEL = 'mb-1.5 block text-xs font-medium text-fg-2';
const Optional = () => <span className="font-normal text-fg-3">(optional)</span>;
const nameOf = (m) => m.profiles?.name || m.profiles?.username || 'Team member';

function Check({ picture, title, text, checked, onChange }) {
  return (
    <label className="flex min-h-14 cursor-pointer items-center gap-3 py-3">
      {picture}
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-medium text-fg">{title}</span>
        <span className="block text-xs text-fg-3">{text}</span>
      </span>
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="h-5 w-5 shrink-0 accent-accent" />
    </label>
  );
}

/** Turns a message into a task without leaving the chat. Its words are only a start: every one can be changed first. */
export default function MakeTask({ message, people, company, onClose, onMade, onTaken }) {
  const place = workplaceOf(company);
  const photo = message.file_url && message.file_meta?.type?.startsWith('image/') ? sentPreview(message.id) || message.file_meta.preview || message.file_url : null;
  const [form, setForm] = useState(() => ({
    deadline: '', customer: '', withPhoto: Boolean(photo), askPhoto: Boolean(place?.photo), ...taskFromMessage(message, people),
  }));
  const [saving, setSaving] = useState(false);
  const set = (more) => setForm((now) => ({ ...now, ...more }));

  const save = async (e) => {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    try {
      const { data } = await API.post(`/companies/${company.id}/tasks`, {
        title: form.title.trim(),
        description: form.description.trim(),
        assignedTo: form.assignedTo,
        deadline: form.deadline,
        customer: form.customer,
        permissions: { ...NEW_TASK_PERMISSIONS, requires_proof_of_work: form.askPhoto },
        messageId: message.id,
        withPhoto: form.withPhoto,
      });
      onMade(data.task.id);
      toast.success(`Task created for ${nameOf(people.find((m) => m.user_id === form.assignedTo) || {})}`);
      if (data.note) toast.error(data.note);
      onClose();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not create the task. Please try again.');
      setSaving(false);
      if ([404, 409].includes(err.response?.status)) { onTaken(); onClose(); }
    }
  };

  return (
    <Modal isOpen onClose={onClose} title="Make a task">
      <form onSubmit={save} className="space-y-4">
        <label className="block">
          <span className={LABEL}>What needs to be done</span>
          <textarea
            rows={2} value={form.title} maxLength={TITLE_MAX} required data-autofocus
            onChange={(e) => set({ title: e.target.value.replace(/\n/g, ' ') })}
            onKeyDown={(e) => { if (e.key === 'Enter' && !e.nativeEvent.isComposing) { e.preventDefault(); e.target.form.requestSubmit(); } }}
            placeholder={(place || WORKPLACES[0]).example} className="ws-input resize-none"
          />
          <span className="mt-1 block text-xs text-fg-3">Change the words as you like. The message in the chat stays as it is.</span>
        </label>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block">
            <span className={LABEL}>Who does it</span>
            <select value={form.assignedTo} onChange={(e) => set({ assignedTo: e.target.value })} required className="ws-input">
              <option value="" disabled>Select...</option>
              {people.map((m) => <option key={m.user_id} value={m.user_id}>{nameOf(m)}</option>)}
            </select>
          </label>
          <div>
            <label className="block">
              <span className={LABEL}>Due date <Optional /></span>
              <input type="date" value={form.deadline} onChange={(e) => set({ deadline: e.target.value })} className="ws-input" />
            </label>
            <div className="mt-1.5"><DueDay value={form.deadline} onChange={(deadline) => set({ deadline })} /></div>
          </div>
        </div>
        <label className="block">
          <span className={LABEL}>Customer <Optional /></span>
          <input value={form.customer} onChange={(e) => set({ customer: e.target.value })} placeholder={(place || WORKPLACES[0]).customer} maxLength={80} autoComplete="off" className="ws-input" />
        </label>
        <label className="block">
          <span className={LABEL}>Details <Optional /></span>
          <textarea rows={form.description ? 4 : 2} value={form.description} onChange={(e) => set({ description: e.target.value })} className="ws-input resize-none" />
        </label>
        <div className="divide-y divide-line border-y border-line">
          {photo && <Check picture={<img src={photo} alt="" className="h-12 w-12 shrink-0 rounded-lg bg-surface-2 object-cover" />} title="Add the photo to the task" text="As the picture from before the work." checked={form.withPhoto} onChange={(withPhoto) => set({ withPhoto })} />}
          <Check picture={<CameraIcon className="h-6 w-6 shrink-0 text-fg-2" />} title="Ask for a photo" text="They send one when the work is finished." checked={form.askPhoto} onChange={(askPhoto) => set({ askPhoto })} />
        </div>
        <button type="submit" disabled={saving || !form.title.trim()} className="ws-btn-primary min-h-12 w-full">{saving ? <><Spinner className="w-4" /> Creating</> : 'Create task'}</button>
      </form>
    </Modal>
  );
}
