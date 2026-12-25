import { useState } from 'react';
import toast from 'react-hot-toast';
import { Trash2 } from 'lucide-react';
import API from '../../services/api';
import { useConfirm } from '../../context/confirmStore';
import { Spinner } from '../Brand';
import Modal from '../Modal';
import ProjectFields from './ProjectFields';

const formOf = (project) => ({
  name: project.name || '',
  description: project.description || '',
  priority: project.priority || 'MEDIUM',
  budget: Number(project.budget) ? String(project.budget) : '',
  deadline: String(project.due_date || project.deadline || '').slice(0, 10),
  objectiveId: project.objective_id || '',
});

/** Edit a project, and delete it when `canDelete`. Mount it to open it, so the form starts from the project as it is now. */
export default function EditProject({ companyId, project, canDelete, onClose, onSaved, onDeleted }) {
  const confirm = useConfirm();
  const [form, setForm] = useState(() => formOf(project));
  const [busy, setBusy] = useState(null); // 'save' or 'delete'
  const url = `/companies/${companyId}/projects/${project.id}`;
  const count = project.tasks?.length || 0;

  const save = async (e) => {
    e.preventDefault();
    setBusy('save');
    try {
      await API.patch(url, form);
      toast.success('Project saved');
      onSaved();
      onClose();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not save the project.');
      setBusy(null);
    }
  };

  const remove = async () => {
    const tasks = count === 0 ? 'It has no tasks.' : count === 1 ? 'Its 1 task is deleted with it, including comments and files.' : `Its ${count} tasks are deleted with it, including their comments and files.`;
    if (!(await confirm({ title: `Delete ${project.name}?`, message: `${tasks} Its chat is deleted too. This cannot be undone.`, confirmLabel: 'Delete project', tone: 'danger' }))) return;
    setBusy('delete');
    try {
      await API.delete(url);
      toast.success('Project deleted');
      onDeleted();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not delete the project.');
      setBusy(null);
    }
  };

  return (
    <Modal isOpen onClose={onClose} title="Edit project" variant="sheet">
      <form onSubmit={save} className="space-y-4 text-xs">
        <ProjectFields value={form} onChange={setForm} companyId={companyId} goal={project.goal} />
        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-line pt-4">
          {canDelete && (
            <button type="button" onClick={remove} disabled={Boolean(busy)} className="ws-btn-danger mr-auto">
              {busy === 'delete' ? <Spinner className="w-4" /> : <Trash2 className="h-4 w-4" />} Delete
            </button>
          )}
          <button type="button" onClick={onClose} className="ws-btn-secondary">Cancel</button>
          <button type="submit" disabled={Boolean(busy) || !form.name.trim()} className="ws-btn-primary">
            {busy === 'save' ? <><Spinner className="w-4" /> Saving…</> : 'Save'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
