import { useState } from 'react';
import { Link } from 'react-router-dom';
import API from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { SettingsSection } from '../settings/SettingsLayout';
import ProveItModal from './ProveItModal';

const GOES = ['Your login, email address and phone number', 'Your photo, bio and skills', 'Your notifications and followers', 'Your place in every company'];
const STAYS = ['Tasks you did, their photos, and who approved them', 'Your attendance and leave', 'Messages you wrote'];

const List = ({ title, lines }) => (
  <div>
    <h3 className="text-sm font-medium text-fg">{title}</h3>
    <ul className="mt-1.5 list-disc space-y-1 pl-5 text-sm text-fg-2">{lines.map((line) => <li key={line}>{line}</li>)}</ul>
  </div>
);

/** The end of the profile page (docs/delete-account.md). An owner hands the company over first. */
export default function DeleteAccount() {
  const { user, companies, closedCompanies, activeCompany, logout } = useAuth();
  const [open, setOpen] = useState(false);
  const owned = companies.filter((m) => m.role === 'OWNER').map((m) => m.companies).filter(Boolean);

  const close = async (password) => {
    await API.post('/auth/account/close', { password });
    await logout({ message: 'Your account is closed. Sign in within 7 days to keep it.' });
  };

  return (
    <SettingsSection id="delete" title="Delete my account">
      <div className="space-y-3 px-4 py-4 sm:px-5">
        {owned.length > 0 ? (
          <>
            <p className="max-w-prose text-sm text-fg-2">You own {owned.map((c) => c.name).join(' and ')}. Hand it to someone else first, so the team keeps its work. Or close it.</p>
            {owned.some((c) => c.id === activeCompany?.id)
              ? (
                <div className="flex flex-wrap gap-2">
                  <Link to="/company-profile?show=hand-over" className="ws-btn-secondary">Hand over {activeCompany.name}</Link>
                  <Link to="/company-profile?show=close" className="ws-btn-secondary">Close {activeCompany.name}</Link>
                </div>
              )
              : <p className="text-sm text-fg-3">Switch to that company, then open Company settings.</p>}
          </>
        ) : (
          <>
            <p className="max-w-prose text-sm text-fg-2">Your account closes at once. You have 7 days to change your mind.</p>
            <button type="button" onClick={() => setOpen(true)} className="ws-btn-danger w-fit">Delete my account</button>
          </>
        )}
      </div>
      <ProveItModal isOpen={open} onClose={() => setOpen(false)} title="Delete my account" confirmLabel="Delete my account" busyLabel="Deleting…" comeBack="/profile" onConfirm={close}>
        <List title="What is deleted" lines={GOES} />
        <List title="What your company keeps" lines={STAYS} />
        <p className="text-sm text-fg-2">Your name stays on that work, shown as “{user?.name} (left)”.</p>
        {closedCompanies.length > 0 && <p className="text-sm text-fg-2">You cannot open {closedCompanies.map((c) => c.name).join(' and ')} again once your account is gone.</p>}
        <p className="text-sm text-fg-2">This signs you out everywhere. Sign in within 7 days to keep your account. After that it cannot come back.</p>
      </ProveItModal>
    </SettingsSection>
  );
}
