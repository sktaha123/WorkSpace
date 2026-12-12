import { useEffect, useRef, useState } from 'react';

const DURATION = 800;
const reduced = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/** Counts from the previous value to the new one. Keeps the decimals of the target. */
export default function useCountUp(target) {
  const goal = Number(target) || 0;
  const decimals = Number.isInteger(goal) ? 0 : 1;
  const [value, setValue] = useState(() => (reduced() ? goal : 0));
  const from = useRef(value);

  useEffect(() => {
    if (reduced()) { setValue(goal); return undefined; }
    const start = from.current;
    let frame;
    let began;
    const step = (time) => {
      began ??= time;
      const t = Math.min(1, (time - began) / DURATION);
      const next = start + (goal - start) * (1 - (1 - t) ** 3);
      from.current = next;
      setValue(next);
      if (t < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    // Frames stop in background tabs: make sure the real number is there regardless.
    const settle = setTimeout(() => { from.current = goal; setValue(goal); }, DURATION + 100);
    return () => { cancelAnimationFrame(frame); clearTimeout(settle); };
  }, [goal]);

  return Number(value.toFixed(decimals));
}
