import { useState } from 'react';
import toast from 'react-hot-toast';
import { offerUndo } from '../../utils/undo';
import { Plus, X } from 'lucide-react';
import API from '../../services/api';
import { useConfirm } from '../../context/confirmStore';
import Modal from '../Modal';
import Avatar from '../ui/Avatar';
import { Spinner } from '../Brand';
import MemberPicker from './MemberPicker';
import useWorkspacePeople from './useWorkspacePeople';

const nameOf = (member) => member.profile?.name || member.profile?.username || 'Member';

/** Who is on a project. Managers add and remove people here. */
export default function ProjectMembers({ companyId, projectId, members, canManage, onChanged }) {
  const confirm = useConfirm();
  const [adding, setAdding] = useState(false);
  const [selected, setSelected] = useState([]);
  const [saving, setSaving] = useState(false);
  const { people, departments, failed } = useWorkspacePeople(companyId, adding);

  const base = `/companies/${companyId}/projects/${projectId}/members`;
  const on = new Set(members.map((m) => m.user_id));
  const close = () => { setAdding(false); setSelected([]); };

  const add = async () => {
    setSaving(true);
    try {
      await API.post(base, { userIds: selected });
      toast.success(selected.length === 1 ? 'Person added' : `${selected.length} people added`);
      close();
      await onChanged();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not add people.');
    } finally {
      setSaving(false);
    }
  };

  const remove = async (member) => {
    // Someone added back is an ordinary member, so only for them it can be undone completely.
    const lead = member.role === 'LEAD';
    if (lead && !(await confirm({ title: 'Remove from project?', message: `${nameOf(member)} will be taken off this project. They stay in the company, and their finished tasks stay here.`, confirmLabel: 'Remove', tone: 'danger' }))) return;
    try {
      await API.delete(`${base}/${member.user_id}`);
      if (lead) toast.success('Removed from the project');
      else offerUndo(`${nameOf(member)} removed`, async () => {
        try { await API.post(base, { userIds: [member.user_id] }); await onChanged(); }
        catch (err) { toast.error(err.response?.data?.message || 'Could not undo that.'); }
      });
      await onChanged();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not remove them.');
    }
  };

  return (
    <section className="ws-section overflow-hidden" aria-labelledby="project-people">
      <div className="flex items-center justify-between gap-3 border-b border-line px-4 py-2.5 sm:px-5">
        <h2 id="project-people" className="text-sm font-semibold text-fg">People <span className="font-normal text-fg-3">{members.length}</span></h2>
        {canManage && (
          <button type="button" className="ws-btn-secondary !px-2.5 !py-1 !text-xs" onClick={() => setAdding(true)}>
            <Plus className="h-3.5 w-3.5" aria-hidden="true" /> Add people
          </button>
        )}
      </div>

      {members.length === 0 ? (
        <p className="px-5 py-8 text-center text-sm text-fg-3">No one is on this project yet.</p>
      ) : (
        <ul className="grid gap-px sm:grid-cols-2 lg:grid-cols-3">
          {members.map((member) => (
            <li key={member.user_id} className="flex items-center gap-3 px-4 py-2.5 sm:px-5">
              <Avatar name={nameOf(member)} src={member.profile?.avatar_url} size="sm" />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm text-fg">{nameOf(member)}</span>
                {member.role === 'LEAD' && <span className="block text-2xs text-fg-3">Project lead</span>}
              </span>
              {canManage && (
                <button type="button" className="rounded-md p-1.5 text-fg-3 hover:bg-surface-2 hover:text-bad" aria-label={`Remove ${nameOf(member)}`} onClick={() => remove(member)}>
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              )}
            </li>
          ))}
        </ul>
      )}

      <Modal
        isOpen={adding}
        onClose={close}
        title="Add people"
        footer={(
          <>
            <button type="button" className="ws-btn-secondary" onClick={close}>Cancel</button>
            <button type="button" className="ws-btn-primary" onClick={add} disabled={saving || selected.length === 0}>
              {saving ? <><Spinner className="w-4" /> Adding…</> : 'Add to project'}
            </button>
          </>
        )}
      >
        <MemberPicker
          people={people && people.filter((p) => !on.has(p.id))}
          departments={departments}
          failed={failed}
          selected={selected}
          onChange={setSelected}
        />
      </Modal>
    </section>
  );
}
