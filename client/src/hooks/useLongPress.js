import { useEffect, useRef } from 'react';

const HOLD_MS = 420;
const MOVED = 10;

/** Press and hold with a finger. Returns the handlers for the element. Scrolling, or lifting early, cancels it. */
export default function useLongPress(onHold) {
  const press = useRef(null);
  const cancel = () => { clearTimeout(press.current?.timer); press.current = null; };
  useEffect(() => cancel, []);
  if (!onHold) return {};
  return {
    onTouchStart: (e) => {
      cancel();
      if (e.touches.length > 1) return;
      const { clientX: x, clientY: y } = e.touches[0];
      press.current = { x, y, timer: setTimeout(() => { press.current = { held: true }; navigator.vibrate?.(10); onHold(); }, HOLD_MS) };
    },
    onTouchMove: (e) => {
      const from = press.current;
      if (from?.timer && Math.hypot(e.touches[0].clientX - from.x, e.touches[0].clientY - from.y) > MOVED) cancel();
    },
    // After a hold, lifting the finger must not tap what is underneath.
    onTouchEnd: (e) => { if (press.current?.held && e.cancelable) e.preventDefault(); cancel(); },
    onTouchCancel: cancel,
  };
}
