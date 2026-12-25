import { useEffect, useRef } from 'react';

// Four threads in the brand reds, as on the landing page and at sign-in (index.css: --ws-strand-*).
const THREADS = [
  { colour: 'var(--ws-strand-a)', wave: 1.0, speed: 1.7, phase: 0.4 },
  { colour: 'var(--ws-strand-b)', wave: 1.7, speed: 1.2, phase: 2.2 },
  { colour: 'var(--ws-strand-c)', wave: 1.3, speed: 2.1, phase: 3.9 },
  { colour: 'var(--ws-strand-d)', wave: 2.1, speed: 1.5, phase: 5.3 },
];
const HEIGHT = 60;
const GAP = 4; // between the threads once they are straight
const SETTLE_MS = 2600;

const smooth = (t) => { const c = Math.max(0, Math.min(1, t)); return c * c * (3 - 2 * c); };

/** One thread as an SVG path. `tied` (0 to 1) is how much of its length is straight; `sway` moves the loose part. */
function threadPath(thread, index, width, tied, sway, time) {
  const steps = Math.max(24, Math.round(width / 9));
  let d = '';
  for (let s = 0; s <= steps; s += 1) {
    const u = s / steps;
    // Everything left of `tied` is straight; the bundle opens up over a short stretch after it.
    const open = tied >= 1 ? 0 : smooth((u - tied) / 0.22) * (1 - 0.35 * smooth((u - 0.86) / 0.14));
    const wave = Math.sin(u * 6.283 * thread.wave + thread.phase + time * thread.speed * sway * 0.5)
      + 0.4 * Math.sin(u * 6.283 * thread.wave * 2.3 - thread.phase);
    const y = HEIGHT / 2 + (index - 1.5) * GAP + open * wave * (HEIGHT / 2 - 12) * 0.72;
    d += `${s ? 'L' : 'M'}${(u * width).toFixed(1)} ${y.toFixed(1)}`;
  }
  return d;
}

/**
 * Today as a bundle of threads: loose where work is still open, straight where it is done. It moves when it appears,
 * when something gets done and when it is touched, then comes to rest. The numbers beside it say the same in words.
 */
export default function DayStrand({ done, total, className = '' }) {
  const svg = useRef(null);
  const tied = useRef(0);
  const start = useRef(() => {});
  const target = total ? done / total : 1;

  useEffect(() => {
    const el = svg.current;
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.dataset.effects === 'off';
    let frame = 0;
    let goal = 0;
    const draw = (sway, time) => {
      const width = el.clientWidth;
      if (!width) return;
      THREADS.forEach((thread, i) => el.children[i].setAttribute('d', threadPath(thread, i, width, tied.current, sway, time)));
    };
    start.current = (next = goal) => {
      goal = next;
      cancelAnimationFrame(frame);
      if (still) { tied.current = goal; draw(0, 0); return; }
      const from = tied.current;
      const began = performance.now();
      const tick = (now) => {
        const t = Math.min(1, (now - began) / SETTLE_MS);
        tied.current = from + (goal - from) * (1 - (1 - Math.min(1, t * 2.2)) ** 3);
        // The swing fades out, so the last frame is the resting picture and nothing jumps.
        draw((1 - t) ** 2, (now - began) / 1000);
        if (t < 1) frame = requestAnimationFrame(tick);
      };
      frame = requestAnimationFrame(tick);
    };
    const resize = new ResizeObserver(() => draw(0, 0));
    resize.observe(el);
    return () => { cancelAnimationFrame(frame); resize.disconnect(); };
  }, []);

  useEffect(() => { start.current(target); }, [target]);

  return (
    <svg ref={svg} height={HEIGHT} onPointerDown={() => start.current()} className={`ws-strand block w-full ${className}`} aria-hidden="true">
      {THREADS.map((thread) => <path key={thread.phase} fill="none" stroke={thread.colour} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />)}
    </svg>
  );
}
