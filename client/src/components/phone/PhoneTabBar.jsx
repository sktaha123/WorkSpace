import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useCounts } from '../../context/liveStore';
import usePhoneTabs from '../../hooks/usePhoneTabs';
import Modal from '../Modal';
import { PlusIcon } from '../Icons';

function Tab({ item, pathname, ownPaths, waiting = '' }) {
  // Screens without a tab of their own live in the menu, so the menu lights up for them.
  const owns = (path) => pathname === path || pathname.startsWith(`${path}/`);
  const active = item.path === '/menu' ? !ownPaths.some(owns) : item.exact ? pathname === item.path : owns(item.path);
  return (
    <Link
      to={item.path}
      aria-current={active ? 'page' : undefined}
      className={`flex h-[52px] flex-col items-center justify-center gap-1 text-2xs transition-transform duration-100 active:scale-95 ${active ? 'font-medium text-fg' : 'text-fg-3'}`}
    >
      <span className="relative">
        <item.icon className={`h-[22px] w-[22px] ${active ? 'text-accent-text' : ''}`} />
        {waiting && <span className="absolute -right-1 -top-0.5 h-2 w-2 rounded-full bg-accent-text ring-2 ring-rail" aria-hidden="true" />}
      </span>
      {item.label}
      {waiting && <span className="sr-only">, {waiting}</span>}
    </Link>
  );
}

/** The phone's main navigation. `floating`: the page scrolls under it. People who can create things get Create in the middle; others get Projects and Chat. */
export default function PhoneTabBar({ floating = true }) {
  const { pathname } = useLocation();
  const { tabs, create } = usePhoneTabs();
  const { reviews, chat } = useCounts();
  const [creating, setCreating] = useState(false);

  const canCreate = create.length > 0;
  const ownPaths = tabs.filter((t) => t.path !== '/menu').map((t) => t.path).filter((p) => p !== '/dashboard').concat(pathname === '/dashboard' ? '/dashboard' : []);
  // What waits behind a tab. Without a Chat tab of their own, people find their messages in the menu.
  const messages = chat > 0 ? `${chat} unread ${chat === 1 ? 'message' : 'messages'}` : '';
  const hasChatTab = tabs.some((t) => t.path === '/chat');
  const waiting = {
    '/chat': messages,
    '/menu': [reviews > 0 && `${reviews} to review`, !hasChatTab && messages].filter(Boolean).join(', '),
  };
  const tab = (item) => <Tab key={item.path} item={item} pathname={pathname} ownPaths={ownPaths} waiting={waiting[item.path]} />;

  return (
    <>
      <nav aria-label="Main" className={`z-20 grid shrink-0 grid-flow-col auto-cols-fr items-center border-t border-line px-1 pb-[env(safe-area-inset-bottom)] ${floating ? 'ws-glass absolute inset-x-0 bottom-0' : 'bg-rail'}`}>
        {tabs.slice(0, 2).map(tab)}
        {canCreate && (
          <button type="button" onClick={() => setCreating(true)} className="flex h-[52px] items-center justify-center transition-transform duration-100 active:scale-90" aria-label="Create">
            <span className="flex h-9 w-12 items-center justify-center rounded-[12px] bg-accent text-accent-fg"><PlusIcon className="h-5 w-5" /></span>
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
