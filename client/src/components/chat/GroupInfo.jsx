import { useState } from 'react';
import { UserPlus, X } from 'lucide-react';
import toast from 'react-hot-toast';
import API from '../../services/api';
import { useConfirm } from '../../context/confirmStore';
import Avatar from '../ui/Avatar';
import Modal from '../Modal';
import MemberPicker from '../projects/MemberPicker';

/** Who is in a group, with everything that can be done with it. `canManage`: may change the group. `onGone`: left or deleted. */
export default function GroupInfo({ chat, companyId, me, people, departments, failed, canManage, onChanged, onGone, onClose }) {
  const ask = useConfirm();
  const [view, setView] = useState('people'); // 'people' | 'add' | 'name'
  const [chosen, setChosen] = useState([]);
  const [name, setName] = useState(chat.name);
  const [busy, setBusy] = useState(false);
  const url = `/companies/${companyId}/communication/groups/${chat.id}`;

  const run = async (request, done) => {
    setBusy(true);
    try { done((await request()).data); } catch (err) { toast.error(err.response?.data?.message || 'Something went wrong. Try again.'); } finally { setBusy(false); }
  };
  const change = (body) => run(() => API.patch(url, body), (data) => { onChanged(data.chat); setView('people'); setChosen([]); });
  const leave = async () => {
    if (!(await ask({ title: `Leave ${chat.name}?`, message: 'You will no longer see its messages. Someone in the group can add you again.', confirmLabel: 'Leave', tone: 'danger' }))) return;
    run(() => API.post(`${url}/leave`), onGone);
  };
  const remove = async () => {
    if (!(await ask({ title: `Delete ${chat.name}?`, message: 'All its messages, photos and files are deleted, for everyone. This cannot be undone.', confirmLabel: 'Delete', tone: 'danger' }))) return;
    run(() => API.delete(url), onGone);
  };
  const takeOut = async (person) => {
    if (await ask({ title: `Remove ${person.name}?`, message: `${person.name} will no longer see this group or its messages.`, confirmLabel: 'Remove', tone: 'danger' })) change({ remove: [person.id] });
  };

  const inside = (people || []).filter((p) => chat.member_ids.includes(p.id)).sort((a, b) => (b.id === me) - (a.id === me));
  const row = 'flex min-h-12 w-full items-center gap-3 px-5 text-left text-sm font-medium hover:bg-surface-2 active:bg-surface-2 disabled:opacity-50';

  if (view === 'add') {
    return (
      <Modal isOpen onClose={onClose} title="Add people">
        <MemberPicker people={people?.filter((p) => !chat.member_ids.includes(p.id)) ?? null} departments={departments} failed={failed} selected={chosen} onChange={setChosen} empty="Everyone in the company is already in this group." />
        <p className="mt-3 text-sm text-fg-3">They can also read what was written before.</p>
        <div className="mt-5 flex gap-2">
          <button type="button" onClick={() => setView('people')} className="ws-btn-secondary min-h-11 flex-1">Back</button>
          <button type="button" onClick={() => change({ add: chosen })} disabled={busy || !chosen.length} className="ws-btn-primary min-h-11 flex-1">Add</button>
        </div>
      </Modal>
    );
  }
  if (view === 'name') {
    return (
      <Modal isOpen onClose={onClose} title="Change the name">
        <form onSubmit={(e) => { e.preventDefault(); if (name.trim()) change({ name }); }}>
          <input data-autofocus aria-label="Name of the group" className="ws-input" value={name} onChange={(e) => setName(e.target.value)} maxLength={60} autoComplete="off" />
          <div className="mt-5 flex gap-2">
            <button type="button" onClick={() => setView('people')} className="ws-btn-secondary min-h-11 flex-1">Back</button>
            <button type="submit" disabled={busy || !name.trim()} className="ws-btn-primary min-h-11 flex-1">Save</button>
          </div>
        </form>
      </Modal>
    );
  }
  return (
    <Modal isOpen onClose={onClose} title={chat.name}>
      <p className="text-sm text-fg-2">{chat.member_ids.length === 1 ? 'Only you are in this group.' : `${chat.member_ids.length} people. Only they can see this group.`}</p>
      {canManage && <button type="button" onClick={() => setView('add')} className="ws-btn-secondary mt-4 min-h-11 w-full"><UserPlus className="h-4 w-4" aria-hidden="true" />Add people</button>}
      <ul className="-mx-5 mt-4 divide-y divide-line border-y border-line">
        {people === null && <li className="px-5 py-4 text-sm text-fg-3">Loading people…</li>}
        {failed && <li className="px-5 py-4 text-sm text-fg-3">The people did not load. Close this and try again.</li>}
        {inside.map((person) => (
          <li key={person.id} className="flex min-h-14 items-center gap-3 px-5">
            <Avatar name={person.name} src={person.avatar} size="md" />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-medium text-fg">{person.id === me ? 'You' : person.name}</span>
              <span className="block text-xs capitalize text-fg-3">{String(person.role || '').toLowerCase()}</span>
            </span>
            {canManage && person.id !== me && <button type="button" onClick={() => takeOut(person)} disabled={busy} aria-label={`Remove ${person.name}`} className="-mr-2.5 flex h-11 w-11 shrink-0 items-center justify-center text-fg-3 hover:text-fg disabled:opacity-50"><X className="h-4 w-4" aria-hidden="true" /></button>}
          </li>
        ))}
      </ul>
      <div className="-mx-5 -mb-2 mt-2">
        {canManage && <button type="button" onClick={() => { setName(chat.name); setView('name'); }} className={`${row} text-fg`}>Change the name</button>}
        <button type="button" onClick={leave} disabled={busy} className={`${row} text-fg`}>Leave group</button>
        {canManage && <button type="button" onClick={remove} disabled={busy} className={`${row} text-bad`}>Delete group</button>}
      </div>
    </Modal>
  );
}
