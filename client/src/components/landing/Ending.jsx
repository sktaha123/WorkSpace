import { useLayoutEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { gsap, getScroller } from './motion';

const HEIGHT = 200;

/** One thread. It pulls straight as you arrive, and plucks like a string when you cross it. */
export default function Ending({ calm }) {
  const root = useRef(null);

  useLayoutEffect(() => {
    const svg = root.current.querySelector('svg');
    const path = svg.querySelector('path');
    const state = { slack: calm ? 0 : 1, pluck: 0 };
    const draw = () => {
      const w = svg.clientWidth;
      const points = [];
      for (let k = 0; k <= 90; k += 1) {
        const n = k / 90;
        const hang = Math.sin(n * Math.PI);
        const y = HEIGHT / 2 + state.slack * hang * (52 * Math.sin(n * 11) + 30 * Math.sin(n * 23 + 1)) + state.pluck * hang;
        points.push(`${(n * w).toFixed(1)} ${y.toFixed(1)}`);
      }
      path.setAttribute('d', `M${points.join('L')}`);
    };
    draw();
    const resize = new ResizeObserver(draw);
    resize.observe(svg);
    if (calm) return () => resize.disconnect();

    const ctx = gsap.context(() => {
      gsap.to(state, { slack: 0, ease: 'power1.inOut', onUpdate: draw, scrollTrigger: { trigger: root.current, scroller: getScroller(), start: 'top 85%', end: 'bottom bottom', scrub: true } });
    }, root);

    let last = null;
    const pluck = (e) => {
      const y = e.clientY - svg.getBoundingClientRect().top - HEIGHT / 2;
      if (last !== null && Math.sign(last) !== Math.sign(y)) {
        const pull = Math.max(-46, Math.min(46, (y - last) * 3)) || 20;
        gsap.killTweensOf(state, 'pluck');
        gsap.timeline().to(state, { pluck: pull, duration: 0.07, ease: 'power2.out', onUpdate: draw }).to(state, { pluck: 0, duration: 1.5, ease: 'elastic.out(1.1, 0.1)', onUpdate: draw });
      }
      last = y;
    };
    const forget = () => { last = null; };
    svg.addEventListener('pointermove', pluck);
    svg.addEventListener('pointerleave', forget);
    return () => { ctx.revert(); gsap.killTweensOf(state); resize.disconnect(); svg.removeEventListener('pointermove', pluck); svg.removeEventListener('pointerleave', forget); };
  }, [calm]);

  return (
    <section ref={root} data-tone="dark" className="relative overflow-clip pb-24 pt-20 lg:pb-32 lg:pt-28">
      <div className="ws-lp-grain absolute inset-0" aria-hidden="true" />
      <div className="ws-lp-wrap relative">
        <h2 className="font-display font-medium text-[clamp(56px,10vw,172px)] leading-[0.95] tracking-[-0.04em]">Start with one goal.</h2>
      </div>
      <svg className="relative my-2 block w-full touch-pan-y" height={HEIGHT} aria-hidden="true"><path fill="none" stroke="#d2394f" strokeWidth="2.5" strokeLinecap="round" /></svg>
      <div className="ws-lp-wrap relative flex flex-wrap items-center gap-x-6 gap-y-3">
        <Link to="/register" className="ws-lp-button">Start free</Link>
        <span className="text-base text-fg-2">Free to use. No card needed.</span>
      </div>
    </section>
  );
}
