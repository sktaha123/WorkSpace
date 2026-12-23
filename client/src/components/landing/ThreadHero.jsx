import { useLayoutEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { gsap, getScroller } from './motion';

// The hero: four tangled ribbons of thread. Scrolling combs them straight into four goals on one time
// axis, with today running through them. The page rows are the source of truth for where the bars go;
// the canvas only draws the thread.
const TODAY = 57;
const GOALS = [
  { title: 'Launch the new website', pct: 64, state: 'On track', text: 'text-ok', loose: [196, 40, 62], tied: [53, 201, 130] },
  { title: 'Ship the pricing page', pct: 75, state: 'On track', text: 'text-ok', loose: [236, 104, 66], tied: [53, 201, 130] },
  { title: 'Win 40 paying teams', pct: 41, state: 'At risk', text: 'text-warn', loose: [128, 24, 44], tied: [244, 171, 60] },
  { title: 'Publish customer stories', pct: 18, state: 'Off track', text: 'text-bad', loose: [240, 170, 160], tied: [244, 89, 95] },
];

const mix = (a, b, t) => a + (b - a) * t;
const ease = (t) => { const c = Math.min(1, Math.max(0, t)); return c * c * (3 - 2 * c); };

function makeThreads(canvas, tracks, state) {
  const ctx = canvas.getContext('2d');
  let W = 0; let H = 0; let bars = [];

  const measure = () => {
    const box = canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = box.width; H = box.height;
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    bars = tracks.map((el) => { const r = el.getBoundingClientRect(); return { x: r.left - box.left, y: r.top - box.top, w: r.width, h: r.height }; });
  };

  const draw = (time) => {
    ctx.clearRect(0, 0, W, H);
    const { p, mx, my, near } = state;
    const count = W < 700 ? 17 : 27;
    const step = W < 700 ? 9 : 14;
    const tint = ease((p - 0.35) / 0.5);
    GOALS.forEach((goal, g) => {
      const bar = bars[g];
      const from = mix(-30, bar.x, ease(p * 1.3));
      const to = mix(W + 30, bar.x + (bar.w * goal.pct) / 100, ease((p - 0.3) / 0.7));
      const rgb = goal.loose.map((c, k) => Math.round(mix(c, goal.tied[k], tint)));
      ctx.lineWidth = mix(1, (bar.h / count) * 0.8, tint);
      for (let i = 0; i < count; i += 1) {
        const u = i / (count - 1);
        ctx.strokeStyle = `rgba(${rgb},${mix(0.28 + 0.5 * Math.abs(Math.sin(i * 2.4 + g)), 0.78 + 0.22 * Math.sin(i * 2.4), tint)})`;
        ctx.beginPath();
        for (let x = from; ; x += step) {
          const at = Math.min(x, to);
          const n = at / W;
          const middle = 0.74 + 0.11 * Math.sin(n * 3.6 + g * 1.7 + time * 0.16) + 0.06 * Math.sin(n * 7.4 - g * 2.1 - time * 0.11);
          const twist = 0.13 * Math.sin(n * 4.6 + g * 1.35 + time * 0.13) + 0.02;
          let y = H * (middle + (u - 0.5) * 2 * twist) + 5 * Math.sin(at * 0.012 + i * 1.9 + time * 0.4);
          if (near > 0.01) {
            const dx = at - mx; const dy = y - my;
            y += (dy < 0 ? -1 : 1) * 46 * near * Math.exp(-(dx * dx + dy * dy) / 16000);
          }
          // Order arrives from the left, the way a comb runs through.
          y = mix(y, bar.y + bar.h * ((i + 0.5) / count), ease(p * 1.75 - n * 0.75));
          if (x === from) ctx.moveTo(at, y); else ctx.lineTo(at, y);
          if (x >= to) break;
        }
        ctx.stroke();
      }
    });
  };
  return { measure, draw };
}

export default function ThreadHero({ calm, onMore }) {
  const root = useRef(null);

  useLayoutEffect(() => {
    const el = root.current;
    const canvas = el.querySelector('canvas');
    const state = { p: calm ? 1 : 0, mx: 0, my: 0, near: 0 };
    const threads = makeThreads(canvas, [...el.querySelectorAll('[data-track]')], state);
    const redraw = () => { threads.measure(); threads.draw(gsap.ticker.time); };
    redraw();
    const resize = new ResizeObserver(redraw);
    resize.observe(canvas);
    if (calm) return () => resize.disconnect();

    // Draw only while the hero is on screen.
    let visible = true;
    const seen = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; });
    seen.observe(canvas);
    const tick = (time) => { if (visible) threads.draw(time); };
    gsap.ticker.add(tick);

    const ctx = gsap.context(() => {
      gsap.from('[data-rise]', { yPercent: 115, duration: 1.1, ease: 'expo.out', stagger: 0.09, delay: 0.1 });
      gsap.from('[data-soft]', { autoAlpha: 0, y: 14, duration: 0.8, ease: 'power3.out', delay: 0.65 });
      gsap.from(canvas, { autoAlpha: 0, duration: 1.4, ease: 'power2.out' });
      gsap.timeline({ defaults: { ease: 'none' }, scrollTrigger: { trigger: el, scroller: getScroller(), start: 'top top', end: 'bottom bottom', scrub: true } })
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
      ctx.revert(); gsap.killTweensOf(state); gsap.ticker.remove(tick); resize.disconnect(); seen.disconnect();
      el.removeEventListener('pointermove', move); el.removeEventListener('pointerleave', leave);
    };
  }, [calm]);

  return (
    <section ref={root} data-tone="dark" className={calm ? 'relative' : 'relative h-[300svh]'}>
      <div className={calm ? 'relative' : 'sticky top-0 h-[100svh] overflow-hidden'}>
        <canvas className="absolute inset-0 h-full w-full" aria-hidden="true" />
        <div className="ws-lp-grain absolute inset-0" aria-hidden="true" />

        <div data-copy className="ws-lp-wrap relative pt-[clamp(104px,17svh,190px)]">
          <h1 className="text-[clamp(50px,8.6vw,148px)] font-semibold leading-[0.98] tracking-[-0.045em]">
            <span className="block overflow-clip"><span data-rise className="block">Know where</span></span>
            <span className="block overflow-clip"><span data-rise className="block">the work stands.</span></span>
          </h1>
          <div data-soft className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-4 lg:mt-10">
            <Link to="/register" className="ws-lp-button">Start free</Link>
            <a href="#how" onClick={onMore} className="flex h-12 items-center text-base text-fg-2 underline-offset-4 hover:text-fg hover:underline">See how it works</a>
          </div>
        </div>

        <div className={`ws-lp-wrap pointer-events-none flex flex-col justify-center ${calm ? 'relative py-24' : 'absolute inset-0 pt-16'}`}>
          <h2 data-goals-title className="mb-14 text-[clamp(34px,5vw,80px)] font-semibold leading-[1.08] tracking-[-0.035em] lg:mb-20">Every goal, against today.</h2>
          <div className="relative">
            <ul className="space-y-7 lg:space-y-[clamp(18px,3.4svh,36px)]">
              {GOALS.map((goal) => (
                <li key={goal.title}>
                  <span data-label className="mb-2 flex justify-between gap-4 text-[15px] lg:text-lg"><span>{goal.title}</span><span className={goal.text}>{goal.state}</span></span>
                  <span data-track className="block h-6 lg:h-[clamp(24px,4.4svh,42px)]" />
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
