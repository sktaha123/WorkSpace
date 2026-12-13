import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Menu } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { usePermissions } from '../hooks/usePermissions';
import { titleFor } from '../utils/pageTitle';
import NotificationCenter from './NotificationCenter';
import { Mark } from './Brand';
import CycleChip from './CycleChip';
import { GoalsIcon, PlusIcon, ProjectsIcon, SearchIcon, TasksIcon } from './Icons';

/** "Create" button: the three things people make most. Each opens that screen's create panel. */
function CreateMenu() {
  const navigate = useNavigate();
  const { activeCompany } = useAuth();
  const { canCreateTask, canManageProjects, canCreateGoals } = usePermissions();
  const [open, setOpen] = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    const close = (e) => { if (!ref.current?.contains(e.target)) setOpen(false); };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, []);

  const items = [
    canCreateTask && { label: 'Task', path: '/tasks', icon: TasksIcon },
    canManageProjects && { label: 'Project', path: '/projects', icon: ProjectsIcon },
    canCreateGoals && { label: 'Goal', path: '/okrs', icon: GoalsIcon },
  ].filter(Boolean);

  // Employees create nothing from here, so they do not get the button.
  if (!activeCompany || !items.length) return null;

  return (
    <div className="relative" ref={ref}>
      <button type="button" className="ws-btn-primary !px-3 !py-1.5 !text-xs" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
        <PlusIcon className="h-4 w-4" />
        <span className="hidden sm:inline">Create</span>
      </button>
      {open && (
        <div className="absolute right-0 top-full z-50 mt-2 w-44 rounded-xl border border-line bg-surface p-1.5 shadow-pop animate-slide-down">
          {items.map((entry) => (
            <button
              key={entry.label}
              type="button"
              onClick={() => { setOpen(false); navigate(entry.path, { state: { create: true } }); }}
              className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[13px] text-fg-2 hover:bg-surface-2"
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

export default function Navbar({ onMobileMenuToggle, onSearch }) {
  const { activeCompany } = useAuth();
  const { pathname } = useLocation();
  const page = titleFor(pathname).split(' · ')[0];

  return (
      <header className="flex h-14 shrink-0 items-center gap-3 border-b border-line px-4 lg:px-6">
        <button onClick={onMobileMenuToggle} className="-ml-1 rounded-lg p-2 text-fg-2 hover:bg-surface-2 lg:hidden" aria-label="Open menu">
          <Menu className="h-5 w-5" />
        </button>
        <Link to="/dashboard" className="flex shrink-0 items-center gap-2 text-fg" aria-label="WorkSphere home">
          <Mark className="w-7" />
          <span className="hidden text-sm font-semibold tracking-tight sm:block">WorkSphere</span>
        </Link>
        <span className="h-4 w-px shrink-0 bg-line-strong" aria-hidden="true" />

        <p className="min-w-0 truncate text-[13px] font-medium text-fg-2">{page}</p>

        <div className="ml-auto flex items-center gap-2">
          <CycleChip companyId={activeCompany?.id} />
          <button
            type="button"
            onClick={onSearch}
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-line bg-surface text-fg-3 hover:border-line-strong lg:hidden"
            aria-label="Search or jump to"
          >
            <SearchIcon className="h-4 w-4" />
          </button>
          <CreateMenu />
          <NotificationCenter />
        </div>
      </header>
  );
}
