import { useState } from 'react';
import toast from 'react-hot-toast';
import API from '../../services/api';
import { Spinner } from '../Brand';
import Modal from '../Modal';
import TaskFields from './TaskFields';

const formOf = (task) => ({
  title: task.title,
  assignedTo: task.assigned_to || '',
  deadline: String(task.deadline || '').slice(0, 10),
  customer: task.customer || '',
  description: task.description || '',
  priority: String(task.priority || 'MEDIUM').toUpperCase(),
  projectId: task.project_id || '',
  permissions: task.permissions || {},
  items: task.sale?.items || [],
  details: task.details || {},
});

/** Corrects a task that is not done yet. Mount it to open it, so the form starts from the task as it is now. */
export default function EditTask({ companyId, task, people, projects, onClose, onSaved }) {
  const [before] = useState(() => formOf(task));
  const [form, setForm] = useState(before);
  const [saving, setSaving] = useState(false);
  // Someone who has left, or a project this person is not in, stays visible until something else is chosen.
  const everyone = !before.assignedTo || people.some((m) => m.user_id === before.assignedTo) ? people
    : [{ user_id: before.assignedTo, role: 'EMPLOYEE', profiles: task.assignee || { name: 'Unknown' } }, ...people];
  const all = !task.projects || projects.some((p) => p.id === task.projects.id) ? projects : [task.projects, ...projects];

  const save = async (e) => {
    e.preventDefault();
    // Only what changed is sent, so nobody else's change made meanwhile is undone.
    const changes = Object.fromEntries(Object.entries(form).filter(([key, value]) => JSON.stringify(value) !== JSON.stringify(before[key])));
    if (!Object.keys(changes).length) { onClose(); return; }
    setSaving(true);
    try {
      await API.patch(`/companies/${companyId}/tasks/${task.id}/status`, changes);
      toast.success('Task saved');
      onSaved();
      onClose();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not save the task.');
      setSaving(false);
    }
  };

  return (
    <Modal isOpen onClose={onClose} title="Edit task" variant="sheet">
      <form onSubmit={save} className="space-y-6">
        {task.repeat && <p className="text-sm text-fg-3">This changes only this one. The next ones change under Repeating.</p>}
        <TaskFields value={form} onChange={setForm} people={everyone} projects={all} companyId={companyId} editing hasSteps={task.subtasks?.length > 0} sent={task.status === 'REVIEW'} />
        <div className="flex flex-col-reverse justify-end gap-2 border-t border-line pt-4 sm:flex-row">
          <button type="button" onClick={onClose} className="ws-btn-secondary w-full sm:w-auto">Cancel</button>
          <button type="submit" disabled={saving || !form.title.trim()} className="ws-btn-primary w-full sm:w-auto">{saving && <Spinner className="w-4" />}Save</button>
        </div>
      </form>
    </Modal>
  );
}
