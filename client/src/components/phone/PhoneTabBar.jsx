import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useCounts } from '../../context/liveStore';
import usePhoneTabs from '../../hooks/usePhoneTabs';
import Modal from '../Modal';
import { PlusIcon } from '../Icons';

function Tab({ item, pathname, ownPaths, waiting = '', named }) {
  // Screens without a tab of their own live in the menu, so the menu lights up for them.
  const owns = (path) => pathname === path || pathname.startsWith(`${path}/`);
  const active = item.path === '/menu' ? !ownPaths.some(owns) : item.exact ? pathname === item.path : owns(item.path);
  return (
    <Link
      to={item.path}
      aria-current={active ? 'page' : undefined}
      className={`flex h-[60px] flex-col items-center justify-center gap-0.5 transition-transform duration-100 active:scale-90 ${active ? 'text-fg [--ws-ic-thread:var(--ws-accent-text)]' : 'text-fg-2'}`}
      aria-label={waiting ? `${item.label}, ${waiting}` : item.label}
    >
      <span className={`relative flex items-center justify-center rounded-xl transition-colors duration-200 ${named ? 'h-8 w-14' : 'h-10 w-14'} ${active ? 'bg-surface-2' : ''}`}>
        <item.icon className="h-[26px] w-[26px]" />
        {waiting && <span className="absolute right-2.5 top-1 h-2.5 w-2.5 rounded-full bg-accent-text ring-2 ring-surface" aria-hidden="true" />}
      </span>
      {named && <span className="text-2xs" aria-hidden="true">{item.label}</span>}
    </Link>
  );
}

/** The phone's main navigation. People who can create things get Create in the middle and icons only, named for screen readers; others get three named tabs. */
export default function PhoneTabBar() {
  const { pathname } = useLocation();
  const { tabs, create, named } = usePhoneTabs();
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
  const tab = (item) => <Tab key={item.path} item={item} pathname={pathname} ownPaths={ownPaths} waiting={waiting[item.path]} named={named} />;

  return (
    <>
      <nav aria-label="Main" className="z-20 grid shrink-0 grid-flow-col auto-cols-fr items-center rounded-t-[20px] bg-surface px-2 pb-[env(safe-area-inset-bottom)]">
        {tabs.slice(0, 2).map(tab)}
        {canCreate && (
          <button type="button" onClick={() => setCreating(true)} className="flex h-[60px] items-center justify-center transition-transform duration-100 active:scale-90" aria-label="Create">
            <span className="flex h-10 w-14 items-center justify-center rounded-xl bg-accent text-accent-fg"><PlusIcon className="h-5 w-5" /></span>
          </button>
        )}
        {tabs.slice(2).map(tab)}
      </nav>

      <Modal isOpen={creating} onClose={() => setCreating(false)} title="Create">
        <ul className="-mx-5 -mt-3 divide-y divide-line">
          {create.map((item) => (
            <li key={item.label}>
              <button type="button" onClick={() => { setCreating(false); item.open(); }} className="flex w-full items-center gap-3.5 px-5 py-3 text-left active:bg-surface-2">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-surface-2 text-fg"><item.icon className="h-6 w-6" /></span>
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
