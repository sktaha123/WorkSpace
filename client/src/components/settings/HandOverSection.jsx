import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { useNavigate } from 'react-router-dom';
import API from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { roleLabel } from '../../utils/roles';
import ProveItModal from '../account/ProveItModal';
import { SettingsRow, SettingsSection } from './SettingsLayout';

/** The owner gives the company to another member and becomes an admin (docs/delete-account.md). */
export default function HandOverSection({ people }) {
  const { activeCompany, user, refreshProfile } = useAuth();
  const navigate = useNavigate();
  const [to, setTo] = useState('');
  const [open, setOpen] = useState(false);
  // Sent here by "Delete my account".
  useEffect(() => { if (window.location.hash === '#hand-over') document.getElementById('hand-over')?.scrollIntoView({ block: 'start' }); }, []);

  const others = people.filter((m) => m.user_id !== user?.id);
  const nameOf = (m) => m.profiles?.name || m.profiles?.username || 'Member';
  const chosen = others.find((m) => m.user_id === to);

  const handOver = async (password) => {
    await API.post(`/companies/${activeCompany.id}/hand-over`, { userId: to, password });
    toast.success(`${nameOf(chosen)} now owns ${activeCompany.name}`);
    setOpen(false);
    await refreshProfile();
    navigate('/members');
  };

  return (
    <SettingsSection id="hand-over" title="Hand over the company" description="Someone else becomes the owner, and you become an admin.">
      {others.length === 0 ? (
        <p className="px-4 py-4 text-sm text-fg-2 sm:px-5">Nobody else is in the company yet. Invite the person who should take over first, or close the company below.</p>
      ) : (
        <SettingsRow label="New owner" htmlFor="new-owner">
          <div className="flex max-w-md flex-wrap items-center gap-2">
            <select id="new-owner" value={to} onChange={(e) => setTo(e.target.value)} className="ws-input min-w-0 flex-1">
              <option value="">Choose a person</option>
              {others.map((m) => <option key={m.user_id} value={m.user_id}>{nameOf(m)} ({roleLabel(m.role)})</option>)}
            </select>
            <button type="button" onClick={() => setOpen(true)} disabled={!chosen} className="ws-btn-secondary shrink-0">Hand over</button>
          </div>
        </SettingsRow>
      )}
      <ProveItModal isOpen={open && Boolean(chosen)} onClose={() => setOpen(false)} title={`Make ${chosen ? nameOf(chosen) : ''} the owner?`} confirmLabel="Hand over" busyLabel="Handing over…" comeBack="/company-profile" onConfirm={handOver}>
        <p className="text-sm text-fg-2">{chosen && nameOf(chosen)} will decide everything about {activeCompany?.name}, including who stays in it. Only they can give it back to you.</p>
      </ProveItModal>
    </SettingsSection>
  );
}
