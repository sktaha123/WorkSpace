import { useEffect, useRef } from 'react';
import { createThreads } from '../../utils/threads';

// The landing page's four threads, in the brand reds. `progress` (0 to 1) says how straight they are:
// loose when the form is empty, tied when it is filled in.
const REDS = [[196, 40, 62], [236, 104, 66], [142, 31, 47], [240, 170, 160]];
const RIBBONS = REDS.map((rgb) => ({ pct: 100, loose: rgb, tied: rgb }));

export default function ThreadPanel({ progress = 0, className = '' }) {
  const root = useRef(null);
  const target = useRef(progress);
  const settle = useRef(null);

  useEffect(() => { target.current = progress; settle.current?.(); }, [progress]);

  useEffect(() => {
    const el = root.current;
    const canvas = el.querySelector('canvas');
    const threads = createThreads(canvas, [...el.querySelectorAll('[data-track]')], RIBBONS, { middle: 0.62 });
    if (!threads) return undefined; // The plain dark panel stays.
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.dataset.effects === 'off';
    const state = { p: still ? target.current : 0 };
    let frame = 0;
    let last = performance.now();

    const resize = new ResizeObserver(() => { threads.measure(); threads.draw(last / 1000, state); });
    resize.observe(canvas);

    if (still) {
      settle.current = () => { state.p = target.current; threads.draw(0, state); };
    } else {
      const tick = (now) => {
        const dt = Math.min(0.05, (now - last) / 1000);
        last = now;
        state.p += (target.current - state.p) * (1 - Math.exp(-dt * 3.2));
        // A hidden panel (display: none) has no size, so there is nothing to draw.
        if (canvas.clientWidth) threads.draw(now / 1000, state);
        frame = requestAnimationFrame(tick);
      };
      frame = requestAnimationFrame(tick);
    }

    // Moving across the threads strums them. A tap or click plucks once.
    const on = (act) => (e) => { if (still) return; const box = canvas.getBoundingClientRect(); act(e.clientX - box.left, e.clientY - box.top); };
    const move = on((x, y) => threads.stroke(x, y));
    const down = on((x, y) => threads.pluck(x, y, 42));
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerdown', down);
    return () => {
      cancelAnimationFrame(frame); resize.disconnect(); threads.destroy(); settle.current = null;
      el.removeEventListener('pointermove', move); el.removeEventListener('pointerdown', down);
    };
  }, []);

  return (
    <div ref={root} className={`overflow-hidden bg-canvas ${className}`} aria-hidden="true">
      <canvas className="absolute inset-0 h-full w-full" />
      <div className="absolute inset-x-0 bottom-[12%] top-[42%] flex flex-col justify-between">
        {RIBBONS.map((ribbon, i) => <span key={i} data-track className="block h-[13%]" />)}
      </div>
    </div>
  );
}
