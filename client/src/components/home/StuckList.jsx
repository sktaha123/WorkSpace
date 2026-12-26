import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import API from '../../services/api';
import Avatar from '../ui/Avatar';
import Modal from '../Modal';
import { Spinner } from '../Brand';
import { ago } from '../../utils/ago';
import { needsPerson, stuckText } from '../../utils/stuck';

function NewDate({ companyId, task, onSaved, onClose }) {
  const [day, setDay] = useState(String(task.deadline || '').slice(0, 10));
  const [saving, setSaving] = useState(false);
  const save = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await API.patch(`/companies/${companyId}/tasks/${task.id}/status`, { deadline: day });
      toast.success('Date changed');
      onSaved();
      onClose();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not change the date.');
      setSaving(false);
    }
  };
  return (
    <Modal
      isOpen onClose={onClose} title="Change date"
      footer={(
        <>
          <button type="button" onClick={onClose} className="ws-btn-secondary">Cancel</button>
          <button type="submit" form="new-date" disabled={saving || !day} className="ws-btn-primary">{saving ? <Spinner className="w-4" /> : 'Save'}</button>
        </>
      )}
    >
      <form id="new-date" onSubmit={save}>
        <label className="block">
          <span className="mb-1.5 block text-sm text-fg-2">{task.title} is due on</span>
          <input type="date" required value={day} onChange={(e) => setDay(e.target.value)} className="ws-input w-full" />
        </label>
      </form>
    </Modal>
  );
}

/** Tasks other people cannot go on with, for whoever can help. Nothing when nobody is stuck. */
export default function StuckList({ companyId, tasks, onChanged }) {
  const navigate = useNavigate();
  const [moving, setMoving] = useState(null);
  const [opening, setOpening] = useState(null);
  if (!tasks.length) return null;

  const message = async (task) => {
    setOpening(task.id);
    try {
      const res = await API.post(`/companies/${companyId}/communication/dm`, { targetUserId: task.assigned_to });
      navigate(`/chat?chat=${res.data.chat.id}`);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not open the chat.');
      setOpening(null);
    }
  };

  return (
    <section className="ws-section" aria-labelledby="stuck">
      <h2 id="stuck" className="border-b border-line px-4 pb-3 text-sm font-semibold text-fg sm:px-5">{tasks.length === 1 ? 'Someone is stuck' : `${tasks.length} tasks are stuck`}</h2>
      <ul className="divide-y divide-line">
        {tasks.map((task) => {
          const name = task.assignee?.name || task.assignee?.username || 'Member';
          return (
            <li key={task.id} className="flex gap-3 px-4 py-4 sm:px-5">
              <Avatar name={name} src={task.assignee?.avatar_url} size="md" />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium text-fg">{task.title}</p>
                <p className="mt-0.5 text-xs text-fg-3">{name}, {ago(task.stuck_at)}</p>
                <p className="mt-1 break-words text-sm text-warn">{stuckText(task)}</p>
                <div className="mt-3 flex flex-wrap gap-2">
                  {needsPerson(task) ? (
                    <button type="button" onClick={() => navigate('/tasks', { state: { openTask: task.id, edit: true } })} className="ws-btn-primary max-lg:flex-1">Choose a person</button>
                  ) : (
                    <>
                      <button type="button" onClick={() => setMoving(task)} className="ws-btn-secondary whitespace-nowrap max-lg:flex-1">Change date</button>
                      <button type="button" onClick={() => message(task)} disabled={opening === task.id} className="ws-btn-primary min-w-0 max-lg:flex-1"><span className="truncate">Message {name.split(' ')[0]}</span></button>
                    </>
                  )}
                </div>
              </div>
            </li>
          );
        })}
      </ul>
      {moving && <NewDate companyId={companyId} task={moving} onSaved={onChanged} onClose={() => setMoving(null)} />}
    </section>
  );
}
