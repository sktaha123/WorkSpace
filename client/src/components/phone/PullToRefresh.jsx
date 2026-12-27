import { useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { RefreshCw } from 'lucide-react';
import { announceChange } from '../../hooks/useLive';
import useDrag from '../../hooks/useDrag';
import { whenLoaded } from '../../services/savedData';

const FAR_ENOUGH = 70;
const MAX = 100;
// Screens that fetch again when told to (hooks/useLive.js). Forms are left out on purpose.
const SCREENS = ['/dashboard', '/calendar', '/tasks', '/okrs', '/projects', '/customers', '/pay', '/counts', '/verifications', '/departments', '/attendance', '/leaves', '/members', '/notifications'];

/** Phones: pulling the page down from its top fetches it again. `scrollRef` is the element that scrolls. */
export default function PullToRefresh({ scrollRef }) {
  const { pathname } = useLocation();
  const [pull, setPull] = useState(0);
  const [busy, setBusy] = useState(false);
  const running = useRef(false);
  const works = SCREENS.some((path) => pathname === path || pathname.startsWith(`${path}/`));

  useDrag(scrollRef, works, {
    axis: 'y',
    canStart: (e) => !running.current && scrollRef.current.scrollTop <= 0 && !e.target.closest('[data-lenis-prevent], input, select, textarea'),
    onMove: (distance) => setPull(Math.min(MAX, distance * 0.5)),
    onEnd: async (distance) => {
      setPull(0);
      if (distance * 0.5 < FAR_ENOUGH) return;
      running.current = true;
      setBusy(true);
      announceChange();
      await new Promise((resolve) => setTimeout(resolve, 500)); // screens start a moment after the announcement
      await whenLoaded();
      running.current = false;
      setBusy(false);
    },
  });

  const y = busy ? 56 : pull;
  return (
    <div className="relative z-10 h-0" role="status" aria-label={busy ? 'Refreshing' : undefined}>
      <span
        aria-hidden="true"
        className={`pointer-events-none absolute left-1/2 top-0 flex h-9 w-9 items-center justify-center rounded-full border border-line bg-surface shadow-pop ${pull ? '' : 'transition-transform duration-200 ease-ws'} ${y ? '' : 'invisible'} ${pull >= FAR_ENOUGH || busy ? 'text-accent-text' : 'text-fg-3'}`}
        style={{ transform: `translate(-50%, ${y - 40}px)` }}
      >
        <RefreshCw className={`h-4 w-4 ${busy ? 'animate-spin' : ''}`} style={busy ? undefined : { transform: `rotate(${pull * 3}deg)` }} />
      </span>
    </div>
  );
}
