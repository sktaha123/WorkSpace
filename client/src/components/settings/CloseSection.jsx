import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { useNavigate } from 'react-router-dom';
import API from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import ProveItModal from '../account/ProveItModal';
import CompanyData from './CompanyData';
import { SettingsSection } from './SettingsLayout';

const same = (a, b) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** The owner takes the company's data along, or closes it (docs/close-company.md). */
export default function CloseSection() {
  const { activeCompany, refreshProfile } = useAuth();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  // Sent here by "Delete my account".
  useEffect(() => { if (window.location.hash === '#close') document.getElementById('close')?.scrollIntoView({ block: 'start' }); }, []);

  const close = async (password) => {
    await API.post(`/companies/${activeCompany.id}/close`, { name, password });
    toast.success(`${activeCompany.name} is closed. You can open it again in your profile`);
    navigate('/profile#closed');
    await refreshProfile();
  };

  return (
    <>
      <SettingsSection id="data" title="Company data" description="Tasks, people, attendance, leave and goals in one Excel file. Chats and photos are not in it.">
        <div className="px-4 py-4 sm:px-5"><CompanyData company={activeCompany} /></div>
      </SettingsSection>
      <SettingsSection id="close" title="Close the company" description="It closes for everyone. You have 30 days to open it again.">
        <div className="px-4 py-4 sm:px-5"><button type="button" onClick={() => setOpen(true)} className="ws-btn-danger w-fit">Close {activeCompany.name}</button></div>
      </SettingsSection>
      <ProveItModal isOpen={open} onClose={() => { setOpen(false); setName(''); }} title={`Close ${activeCompany.name}?`} confirmLabel="Close the company" busyLabel="Closing…" blocked={!same(name, activeCompany.name)} comeBack="/company-profile" onConfirm={close}>
        <p className="text-sm text-fg-2">Nobody can open it from now on. Everyone in it gets a notice, and keeps their own account.</p>
        <p className="text-sm text-fg-2">For 30 days you can open it again in your profile, with everything as it was. Then its tasks, photos, chats, goals, attendance and files are deleted for good.</p>
        <div className="space-y-1.5">
          <p className="text-sm text-fg-2">Keep a copy first:</p>
          <CompanyData company={activeCompany} />
        </div>
        <div className="space-y-1.5">
          <label htmlFor="close-name" className="text-xs font-medium text-fg-2">Write {activeCompany.name} to go on</label>
          <input id="close-name" type="text" autoComplete="off" autoCapitalize="none" required value={name} onChange={(e) => setName(e.target.value)} className="ws-input" />
        </div>
      </ProveItModal>
    </>
  );
}
