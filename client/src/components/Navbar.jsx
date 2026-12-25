import { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import useCreateItems from '../hooks/useCreateItems';
import useFeatures from '../hooks/useFeatures';
import { titleFor } from '../utils/pageTitle';
import NotificationCenter from './NotificationCenter';
import { Logo } from './Brand';
import CycleChip from './CycleChip';
import { PlusIcon } from './Icons';

/** "Create" button: the three things people make most. Each opens that screen's create panel. */
function CreateMenu() {
  const items = useCreateItems();
  const [open, setOpen] = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    const close = (e) => { if (!ref.current?.contains(e.target)) setOpen(false); };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, []);

  // Employees create nothing from here, so they do not get the button.
  if (!items.length) return null;

  return (
    <div className="relative" ref={ref}>
      <button type="button" className="ws-btn-primary !px-3 !py-1.5 !text-xs" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
        <PlusIcon className="h-4 w-4" />
        Create
      </button>
      {open && (
        <div className="absolute right-0 top-full z-50 mt-2 w-44 rounded-xl border border-line bg-surface p-1.5 shadow-pop animate-slide-down">
          {items.map((entry) => (
            <button
              key={entry.label}
              type="button"
              onClick={() => { setOpen(false); entry.open(); }}
              className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm text-fg-2 hover:bg-surface-2"
            >
              <entry.icon className="h-4 w-4" />
              {entry.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/** Desktop top bar. Phones have their own (components/phone/PhoneTopBar.jsx). */
export default function Navbar() {
  const { activeCompany } = useAuth();
  const has = useFeatures();
  const { pathname } = useLocation();
  const page = titleFor(pathname).split(' · ')[0];

  return (
      <header className="flex h-14 shrink-0 items-center gap-3 px-8">
        <Link to="/dashboard" className="flex shrink-0 items-center gap-2 text-fg" aria-label="Goalstrand home">
          <Logo className="h-[1.125rem]" />
        </Link>
        <span className="h-4 w-px shrink-0 bg-line-strong" aria-hidden="true" />

        <p className="min-w-0 truncate text-sm font-medium text-fg-2">{page}</p>

        <div className="ml-auto flex items-center gap-2">
          {has('GOALS') && <CycleChip companyId={activeCompany?.id} />}
          <CreateMenu />
          <NotificationCenter />
        </div>
      </header>
  );
}
