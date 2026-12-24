import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Check, ChevronsUpDown } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import useSwitchCompany from '../../hooks/useSwitchCompany';
import Modal from '../Modal';
import Avatar from '../ui/Avatar';
import { BellIcon, PlusIcon } from '../Icons';

const roleLabel = (role) => String(role || 'member').toLowerCase().replace(/^./, (c) => c.toUpperCase());
const ROW = 'flex min-h-[56px] w-full items-center gap-3.5 px-5 text-left active:bg-surface-2';

/** Phones: the company you are in, in the top bar. Opens the list of your companies. `compact` hides the name. */
export default function CompanySwitcher({ compact }) {
  const { activeCompany, companies } = useAuth();
  const switchTo = useSwitchCompany();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const go = (path) => { setOpen(false); navigate(path); };
  const name = activeCompany?.name || 'No company yet';

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} aria-haspopup="dialog" aria-label={`${name}. Switch company`} className="flex h-12 min-w-0 items-center gap-2 rounded-lg pl-2 pr-1 active:opacity-60">
        <Avatar name={activeCompany?.name || 'W'} src={activeCompany?.logo} size="sm" square />
        {!compact && <span className="truncate text-sm font-medium text-fg">{name}</span>}
        <ChevronsUpDown className="h-4 w-4 shrink-0 text-fg-3" aria-hidden="true" />
      </button>

      <Modal isOpen={open} onClose={() => setOpen(false)} title="Your companies">
        <ul className="-mx-5 -mt-3 divide-y divide-line">
          {companies.map(({ companies: company, role }) => company && (
            <li key={company.id}>
              <button type="button" onClick={() => { setOpen(false); switchTo(company); }} aria-current={company.id === activeCompany?.id || undefined} className={ROW}>
                <Avatar name={company.name} src={company.logo} size="sm" square />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium text-fg">{company.name}</span>
                  <span className="block text-xs text-fg-3">{roleLabel(role)}</span>
                </span>
                {company.id === activeCompany?.id && <Check className="h-5 w-5 shrink-0 text-accent-text" aria-hidden="true" />}
              </button>
            </li>
          ))}
          <li><button type="button" onClick={() => go('/invites')} className={`${ROW} text-sm text-fg-2`}><BellIcon className="mx-1 h-5 w-5 shrink-0" /> Invitations</button></li>
          <li><button type="button" onClick={() => go('/companies/new')} className={`${ROW} text-sm text-fg-2`}><PlusIcon className="mx-1 h-5 w-5 shrink-0" /> Create a company</button></li>
        </ul>
      </Modal>
    </>
  );
}
