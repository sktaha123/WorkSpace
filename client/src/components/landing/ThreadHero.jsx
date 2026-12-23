import { useLayoutEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { gsap, getScroller } from './motion';
import { createThreads } from '../../utils/threads';

// The hero: four tangled ribbons of thread. Scrolling combs them straight into four goals on one time
// axis, with today running through them. The page rows are the source of truth for where the bars go;
// the canvas only draws the thread (see utils/threads.js).
const TODAY = 57;
const GOALS = [
  { title: 'Launch the new website', pct: 64, state: 'On track', text: 'text-ok', loose: [196, 40, 62], tied: [53, 201, 130] },
  { title: 'Ship the pricing page', pct: 75, state: 'On track', text: 'text-ok', loose: [236, 104, 66], tied: [53, 201, 130] },
  { title: 'Win 40 paying teams', pct: 41, state: 'At risk', text: 'text-warn', loose: [128, 24, 44], tied: [244, 171, 60] },
  { title: 'Publish customer stories', pct: 18, state: 'Off track', text: 'text-bad', loose: [240, 170, 160], tied: [244, 89, 95] },
];

export default function ThreadHero({ calm, onMore }) {
  const root = useRef(null);
  const [plain, setPlain] = useState(false);

  useLayoutEffect(() => {
    const el = root.current;
    const canvas = el.querySelector('canvas');
    const state = { p: calm ? 1 : 0, mx: 0, my: 0, near: 0 };
    const threads = createThreads(canvas, [...el.querySelectorAll('[data-track]')], GOALS);
    if (!threads) setPlain(true);
    const lost = () => setPlain(true);
    canvas.addEventListener('webglcontextlost', lost);
    const redraw = () => { threads?.measure(); threads?.draw(gsap.ticker.time, state); };
    redraw();
    const resize = new ResizeObserver(redraw);
    resize.observe(canvas);
    const release = () => { resize.disconnect(); canvas.removeEventListener('webglcontextlost', lost); threads?.destroy(); };
    if (calm) return release;

    // Draw only while the hero is on screen.
    let visible = true;
    const seen = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; });
    seen.observe(canvas);
    const tick = (time) => { if (visible) threads?.draw(time, state); };
    gsap.ticker.add(tick);

    const ctx = gsap.context(() => {
      gsap.from('[data-rise]', { yPercent: 115, duration: 1.1, ease: 'expo.out', stagger: 0.09, delay: 0.1 });
      gsap.from('[data-soft]', { autoAlpha: 0, y: 14, duration: 0.8, ease: 'power3.out', delay: 0.65 });
      gsap.from(canvas, { opacity: 0, duration: 1.4, ease: 'power2.out' });
      gsap.timeline({ defaults: { ease: 'none' }, scrollTrigger: { trigger: el, scroller: getScroller(), start: 'top top', end: 'bottom bottom', scrub: 0.45 } })
        .to('[data-copy]', { yPercent: -35, autoAlpha: 0, duration: 0.26, ease: 'power1.in' }, 0.02)
        .to(state, { p: 1, duration: 0.66 }, 0.06)
        .fromTo('[data-goals-title]', { autoAlpha: 0, y: 40 }, { autoAlpha: 1, y: 0, duration: 0.16, ease: 'power2.out' }, 0.42)
        .fromTo('[data-label]', { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.08, stagger: 0.03 }, 0.62)
        .fromTo('[data-today]', { scaleY: 0 }, { scaleY: 1, duration: 0.12, ease: 'power2.inOut' }, 0.74)
        .fromTo('[data-today-label]', { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.05 }, 0.74)
        .to({}, { duration: 0.12 });
    }, el);

    const moveX = gsap.quickTo(state, 'mx', { duration: 0.5, ease: 'power3' });
    const moveY = gsap.quickTo(state, 'my', { duration: 0.5, ease: 'power3' });
    const near = gsap.quickTo(state, 'near', { duration: 0.7, ease: 'power2' });
    const move = (e) => { if (e.pointerType === 'touch') return; const box = canvas.getBoundingClientRect(); moveX(e.clientX - box.left); moveY(e.clientY - box.top); near(1); };
    const leave = () => near(0);
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerleave', leave);

    return () => {
      ctx.revert(); gsap.killTweensOf(state); gsap.ticker.remove(tick); seen.disconnect(); release();
      el.removeEventListener('pointermove', move); el.removeEventListener('pointerleave', leave);
    };
  }, [calm]);

  return (
    <section ref={root} data-tone="dark" className={calm ? 'relative' : 'relative h-[300svh]'}>
      <div className={calm ? 'relative' : 'sticky top-0 h-[100svh] overflow-hidden'}>
        {plain && <div className="ws-lp-grain absolute inset-0" aria-hidden="true" />}
        <canvas className={`absolute inset-0 h-full w-full ${plain ? 'invisible' : ''}`} aria-hidden="true" />

        <div data-copy className="ws-lp-wrap relative will-change-transform pt-[clamp(104px,17svh,190px)]">
          <h1 className="font-display font-medium text-[clamp(56px,10vw,172px)] leading-[0.92] tracking-[-0.04em]">
            <span className="block overflow-clip"><span data-rise className="block">Know where</span></span>
            <span className="block overflow-clip"><span data-rise className="block">the work stands.</span></span>
          </h1>
          <div data-soft className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-4 lg:mt-10">
            <Link to="/register" className="ws-lp-button">Start free</Link>
            <a href="#how" onClick={onMore} className="flex h-12 items-center text-base text-fg-2 underline-offset-4 hover:text-fg hover:underline">See how it works</a>
          </div>
        </div>

        <div className={`ws-lp-wrap pointer-events-none flex flex-col justify-center ${calm ? 'relative py-24' : 'absolute inset-0 pt-16'}`}>
          <h2 data-goals-title className="mb-14 font-display font-medium text-[clamp(40px,5.8vw,94px)] leading-[1] tracking-[-0.035em] lg:mb-20">Every goal, against today.</h2>
          <div className="relative">
            <ul className="space-y-7 lg:space-y-[clamp(18px,3.4svh,36px)]">
              {GOALS.map((goal) => (
                <li key={goal.title}>
                  <span data-label className="mb-2 flex justify-between gap-4 text-[15px] lg:text-lg"><span>{goal.title}</span><span className={goal.text}>{goal.state}</span></span>
                  <span data-track className="block h-6 lg:h-[clamp(24px,4.4svh,42px)]">
                    {plain && <span data-label className="block h-full" style={{ width: `${goal.pct}%`, background: `rgb(${goal.tied})` }} />}
                  </span>
                </li>
              ))}
            </ul>
            <span data-today className="absolute -bottom-5 -top-5 w-[3px] origin-top -translate-x-1/2 bg-white" style={{ left: `${TODAY}%` }} aria-hidden="true" />
            <span data-today-label className="absolute -top-11 -translate-x-1/2 text-sm font-medium" style={{ left: `${TODAY}%` }}>Today</span>
          </div>
          <p data-label className="mt-9 text-[13px] text-fg-3">Example goals</p>
        </div>
      </div>
    </section>
  );
}
