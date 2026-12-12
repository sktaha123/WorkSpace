import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Menu } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { usePermissions } from '../hooks/usePermissions';
import { titleFor } from '../utils/pageTitle';
import CommandPalette from './CommandPalette';
import NotificationCenter from './NotificationCenter';
import { Mark } from './Brand';
import { GoalsIcon, PlusIcon, ProjectsIcon, SearchIcon, TasksIcon } from './Icons';

const initials = (value) => {
  const words = String(value || '').trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return 'U';
  return (words.length === 1 ? words[0].slice(0, 2) : words[0][0] + words[1][0]).toUpperCase();
};

/** "Create" button: the three things people make most. Each opens that screen's create panel. */
function CreateMenu() {
  const navigate = useNavigate();
  const { activeCompany } = useAuth();
  const { canCreateTask, canManageProjects } = usePermissions();
  const [open, setOpen] = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    const close = (e) => { if (!ref.current?.contains(e.target)) setOpen(false); };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, []);

  if (!activeCompany) return null;

  const items = [
    canCreateTask && { label: 'Task', path: '/tasks', icon: TasksIcon },
    canManageProjects && { label: 'Project', path: '/projects', icon: ProjectsIcon },
    { label: 'Goal', path: '/okrs', icon: GoalsIcon },
  ].filter(Boolean);

  return (
    <div className="relative" ref={ref}>
      <button type="button" className="ws-btn-primary !px-3 !py-1.5 !text-xs" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
        <PlusIcon className="h-4 w-4" />
        <span className="hidden sm:inline">Create</span>
      </button>
      {open && (
        <div className="absolute right-0 top-full z-50 mt-2 w-44 rounded-xl border border-slate-200 bg-white p-1.5 shadow-lg animate-slide-down">
          {items.map((entry) => (
            <button
              key={entry.label}
              type="button"
              onClick={() => { setOpen(false); navigate(entry.path, { state: { create: true } }); }}
              className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[13px] text-slate-700 hover:bg-slate-100"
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

export default function Navbar({ onMobileMenuToggle }) {
  const { user, activeCompany } = useAuth();
  const { pathname } = useLocation();
  const [isCommandOpen, setIsCommandOpen] = useState(false);
  const closeCommand = useCallback(() => setIsCommandOpen(false), []);
  const page = titleFor(pathname).split(' · ')[0];

  useEffect(() => {
    const onKey = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setIsCommandOpen((value) => !value);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  return (
    <>
      <header className="flex h-14 shrink-0 items-center gap-3 border-b border-slate-200 bg-white px-4 lg:px-6">
        <button onClick={onMobileMenuToggle} className="-ml-1 rounded-lg p-2 text-slate-700 hover:bg-slate-100 lg:hidden" aria-label="Open menu">
          <Menu className="h-5 w-5" />
        </button>
        <Link to="/dashboard" className="text-slate-900 lg:hidden" aria-label="Home">
          <Mark className="w-7" />
        </Link>

        <p className="min-w-0 truncate text-[13px] text-slate-500">
          {activeCompany && <span className="hidden md:inline">{activeCompany.name} / </span>}
          <span className="font-medium text-slate-900">{page}</span>
        </p>

        <div className="ml-auto flex items-center gap-2">
          <button
            type="button"
            onClick={() => setIsCommandOpen(true)}
            className="flex h-8 items-center gap-2 rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-500 hover:border-slate-300 md:w-64"
            aria-label="Search or jump to"
          >
            <SearchIcon className="h-4 w-4" />
            <span className="hidden md:inline">Search or jump to…</span>
            <kbd className="ml-auto hidden rounded border border-slate-200 px-1.5 text-[10px] font-medium md:inline">Ctrl K</kbd>
          </button>
          <CreateMenu />
          <NotificationCenter />
          <Link
            to="/profile"
            className="flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-full bg-slate-900 text-xs font-semibold text-white hover:ring-2 hover:ring-slate-300"
            title="Profile"
          >
            {user?.avatar_url ? (
              <img src={user.avatar_url} alt="" className="h-full w-full object-cover" />
            ) : (
              <span>{initials(user?.name || user?.username || user?.email)}</span>
            )}
          </Link>
        </div>
      </header>

      <CommandPalette isOpen={isCommandOpen} onClose={closeCommand} />
    </>
  );
}
