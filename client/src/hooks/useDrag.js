import { useEffect, useRef } from 'react';
import { listenDrag } from '../utils/drag';

/** Listens for a drag on `ref` while `enabled`. The handlers may change on every render. See utils/drag.js. */
export default function useDrag(ref, enabled, handlers) {
  const latest = useRef(handlers);
  useEffect(() => { latest.current = handlers; });
  const { axis, sign } = handlers;

  useEffect(() => {
    if (!enabled || !ref.current) return undefined;
    return listenDrag(ref.current, {
      axis,
      sign,
      canStart: (e) => latest.current.canStart?.(e) ?? true,
      onMove: (distance) => latest.current.onMove(distance),
      onEnd: (distance, speed) => latest.current.onEnd(distance, speed),
    });
  }, [ref, enabled, axis, sign]);
}
