import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Menu } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import useCreateItems from '../../hooks/useCreateItems';
import Modal from '../Modal';
import { ChatIcon, GoalsIcon, HomeIcon, PlusIcon, ProjectsIcon, TasksIcon } from '../Icons';

const HOME = { path: '/dashboard', label: 'Home', icon: HomeIcon };
const WORK = { path: '/tasks', label: 'My work', icon: TasksIcon };
const GOALS = { path: '/okrs', label: 'Goals', icon: GoalsIcon };
const PROJECTS = { path: '/projects', label: 'Projects', icon: ProjectsIcon };
const CHAT = { path: '/chat', label: 'Chat', icon: ChatIcon };
const MENU = { path: '/menu', label: 'Menu', icon: Menu };

function Tab({ item, pathname, ownPaths }) {
  // Screens without a tab of their own live in the menu, so the menu lights up for them.
  const owns = (path) => pathname === path || pathname.startsWith(`${path}/`);
  const active = item === MENU ? !ownPaths.some(owns) : item === HOME ? pathname === '/dashboard' : owns(item.path);
  return (
    <Link
      to={item.path}
      aria-current={active ? 'page' : undefined}
      className={`flex h-[60px] flex-col items-center justify-center gap-0.5 text-2xs transition-transform duration-100 active:scale-95 ${active ? 'font-medium text-fg' : 'text-fg-3'}`}
    >
      <span className={`flex h-7 w-14 items-center justify-center rounded-full transition-colors ${active ? 'bg-accent-soft text-accent-text' : ''}`}>
        <item.icon className="h-[22px] w-[22px]" />
      </span>
      {item.label}
    </Link>
  );
}

/** The phone's main navigation. People who can create things get Create in the middle; others get Projects and Chat. */
export default function PhoneTabBar() {
  const { pathname } = useLocation();
  const { activeCompany } = useAuth();
  const create = useCreateItems();
  const [creating, setCreating] = useState(false);

  const canCreate = create.length > 0;
  const tabs = !activeCompany ? [HOME, MENU] : canCreate ? [HOME, WORK, GOALS, MENU] : [HOME, WORK, PROJECTS, CHAT, MENU];
  const ownPaths = tabs.filter((t) => t !== MENU).map((t) => t.path).filter((p) => p !== '/dashboard').concat(pathname === '/dashboard' ? '/dashboard' : []);
  const tab = (item) => <Tab key={item.path} item={item} pathname={pathname} ownPaths={ownPaths} />;

  return (
    <>
      <nav aria-label="Main" className="z-20 grid shrink-0 grid-flow-col auto-cols-fr items-center border-t border-line bg-rail px-1 pb-[env(safe-area-inset-bottom)]">
        {tabs.slice(0, 2).map(tab)}
        {canCreate && (
          <button type="button" onClick={() => setCreating(true)} className="flex h-[60px] items-center justify-center transition-transform duration-100 active:scale-90" aria-label="Create">
            <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-accent text-accent-fg shadow-pop"><PlusIcon className="h-5 w-5" /></span>
          </button>
        )}
        {tabs.slice(2).map(tab)}
      </nav>

      <Modal isOpen={creating} onClose={() => setCreating(false)} title="Create">
        <ul className="-mx-5 -mt-3 divide-y divide-line">
          {create.map((item) => (
            <li key={item.label}>
              <button type="button" onClick={() => { setCreating(false); item.open(); }} className="flex w-full items-center gap-4 px-5 py-3.5 text-left active:bg-surface-2">
                <item.icon className="h-6 w-6 shrink-0 text-accent-text" />
                <span>
                  <span className="block text-sm font-medium text-fg">{item.label}</span>
                  <span className="block text-xs text-fg-3">{item.text}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      </Modal>
    </>
  );
}
