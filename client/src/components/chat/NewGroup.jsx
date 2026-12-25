import { useId, useState } from 'react';
import API from '../../services/api';
import { SaveModal } from '../leave/LeaveSettings';
import MemberPicker from '../projects/MemberPicker';

/** A group: a name and the people in it. `people` without the one who makes it, `departments` to add at once. */
export default function NewGroup({ companyId, people, departments, failed, onClose, onMade }) {
  const id = useId();
  const [name, setName] = useState('');
  const [members, setMembers] = useState([]);
  return (
    <SaveModal
      title="New group"
      onClose={onClose}
      ready={Boolean(name.trim()) && members.length > 0}
      save={async () => { const res = await API.post(`/companies/${companyId}/communication/groups`, { name, members }); onMade(res.data.chat); return res; }}
      onSaved={() => {}}
    >
      <div>
        <label htmlFor={id} className="mb-1.5 block text-sm font-medium text-fg">Name</label>
        <input id={id} data-autofocus className="ws-input" value={name} onChange={(e) => setName(e.target.value)} maxLength={60} placeholder="Site team" autoComplete="off" />
      </div>
      <div>
        <p className="mb-1.5 text-sm font-medium text-fg">People</p>
        <MemberPicker people={people} departments={departments} failed={failed} selected={members} onChange={setMembers} empty="Nobody else is in the company yet." />
      </div>
      <p className="text-sm text-fg-3">Only the people in the group can see it.</p>
    </SaveModal>
  );
}
