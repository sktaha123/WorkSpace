import { useRef, useState } from 'react';
import { useIsPhone } from '../../hooks/useIsPhone';
import useDrag from '../../hooks/useDrag';

const FAR_ENOUGH = 96;
const MAX = 150;
const EDGE = 28; // the phone's own "back" swipe starts here

/**
 * A list row that can be swiped to the right to do one thing. `action` is { label, run } or null. It is a shortcut:
 * the same action must also be reachable by a tap. On desktop this is a plain <li>.
 */
export default function SwipeRow({ action, className = '', children }) {
  const isPhone = useIsPhone();
  const ref = useRef(null);
  const [offset, setOffset] = useState(0);
  const [dragging, setDragging] = useState(false);
  const ready = offset >= FAR_ENOUGH;

  useDrag(ref, isPhone && Boolean(action), {
    axis: 'x',
    canStart: (e) => e.touches[0].clientX > EDGE,
    onMove: (distance) => { setDragging(true); setOffset(Math.min(MAX, distance)); },
    onEnd: (distance) => {
      setDragging(false);
      setOffset(0);
      if (distance >= FAR_ENOUGH) action?.run();
    },
  });

  if (!isPhone || !action) return <li className={className}>{children}</li>;

  return (
    <li ref={ref} className="relative touch-pan-y overflow-hidden">
      {offset > 0 && (
        <span aria-hidden="true" className={`absolute inset-y-0 left-0 flex items-center px-4 text-sm font-medium transition-colors duration-150 ${ready ? 'bg-accent text-accent-fg' : 'bg-surface-2 text-fg-2'}`} style={{ width: offset }}>
          <span className="whitespace-nowrap">{action.label}</span>
        </span>
      )}
      <div className={className} style={{ transform: offset ? `translateX(${offset}px)` : undefined, transition: dragging ? 'none' : 'transform 200ms var(--ease-ws)' }}>
        {children}
      </div>
    </li>
  );
}
