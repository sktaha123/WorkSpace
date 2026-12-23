import { useLayoutEffect, useRef } from 'react';
import { gsap, getScroller } from './motion';
import StoryScene from './StoryScene';

const STEPS = [
  ['Set the goal.', 'One number everyone can see.'],
  ['Hand it out.', 'One owner and one date per task.'],
  ['Approve it.', 'Or send it back with a note.'],
  ['See it move.', 'Each check-in updates the goal.'],
];
// When each step takes over, on a timeline that runs from 0 to 4. The step list and the scene share it.
const STARTS = [0, 0.7, 1.7, 2.75];
const LENGTH = 4;
// The same rule as the wide layout in index.css.
const WIDE = '(min-width: 1024px), (min-width: 700px) and (max-height: 520px)';

/** One goal, start to finish: it is set, split into tasks, one is approved, and a check-in moves it past today. */
export default function Story({ calm }) {
  const root = useRef(null);

  useLayoutEffect(() => {
    if (calm) return undefined;
    const mm = gsap.matchMedia(root);
    mm.add({ wide: WIDE, any: 'all' }, ({ conditions }) => {
      const { wide } = conditions;
      const q = gsap.utils.selector(root);
      const scroll = { trigger: root.current, scroller: getScroller(), scrub: true, invalidateOnRefresh: true };

      // Where the story starts: the goal alone in the middle, behind pace.
      gsap.set(q('[data-green], [data-track], [data-done], [data-approved]'), { autoAlpha: 0 });
      gsap.set(q('[data-risk], [data-due]'), { autoAlpha: 1 });
      gsap.set(q('[data-thread]'), { strokeDasharray: '1 2', strokeDashoffset: 1 });
      gsap.set(q('[data-pulse]'), { strokeDasharray: '0.14 3' });
      // Staggered tweens only hide their first item up front, so hide the rest here.
      gsap.set(q('[data-task]'), { autoAlpha: 0 });
      gsap.set(q('[data-face]'), { scale: 0 });
      if (!wide) gsap.set(q('[data-step]:not(:first-child) [data-slide]'), { autoAlpha: 0 });
      gsap.set(q('[data-count]'), { textContent: 40 });
      gsap.set(q('[data-pages]'), { textContent: 4 });

      const middle = () => q('.ws-how-scene')[0].offsetHeight * (wide ? 0.3 : 0.24);
      gsap.fromTo(q('[data-bar]'), { width: '0%' }, { width: '40%', ease: 'power2.out', scrollTrigger: { ...scroll, start: 'top 60%', end: 'top top' } });

      const tl = gsap.timeline({ defaults: { ease: 'power2.inOut' }, scrollTrigger: { ...scroll, start: 'top top', end: 'bottom bottom' } });
      tl.fromTo(q('[data-line]'), { [wide ? 'scaleY' : 'scaleX']: 0 }, { [wide ? 'scaleY' : 'scaleX']: 1, ease: 'none', duration: LENGTH }, 0);

      // The step list. Wide: all four stay, the current one is lit. Phones: one at a time.
      const steps = q('[data-step]');
      steps.forEach((step, i) => {
        const at = STARTS[i];
        const text = step.querySelector('[data-text]');
        if (wide) {
          if (i > 0) tl.fromTo(step, { opacity: 0.26 }, { opacity: 1, duration: 0.18 }, at).fromTo(text, { autoAlpha: 0, y: -8 }, { autoAlpha: 1, y: 0, duration: 0.2 }, at + 0.04);
          if (i < 3) tl.to(step, { opacity: 0.26, duration: 0.18 }, STARTS[i + 1]).to(text, { autoAlpha: 0, duration: 0.12 }, STARTS[i + 1]);
        } else {
          const slides = step.querySelectorAll('[data-slide]');
          if (i > 0) tl.fromTo(slides, { yPercent: 150, autoAlpha: 0 }, { yPercent: 0, autoAlpha: 1, duration: 0.2, ease: 'power3.out', stagger: 0.03 }, at + 0.06);
          if (i < 3) tl.to(slides, { yPercent: -150, autoAlpha: 0, duration: 0.17, ease: 'power2.in' }, STARTS[i + 1] - 0.13);
        }
      });

      // 2. The goal rises, threads run down from it, and each one ends in a task with an owner.
      tl.fromTo(q('[data-goal]'), { y: middle }, { y: 0, duration: 0.4 }, 0.5)
        .to(q('[data-thread]'), { strokeDashoffset: 0, duration: 0.5, stagger: 0.012 }, 0.72)
        .fromTo(q('[data-task]'), { autoAlpha: 0, y: 14 }, { autoAlpha: 1, y: 0, duration: 0.22, stagger: 0.07, ease: 'power2.out' }, 0.98)
        .fromTo(q('[data-face]'), { scale: 0 }, { scale: 1, duration: 0.2, stagger: 0.07, ease: 'back.out(2)' }, 1.08);

      // 3. The first task opens for review, is approved, and folds back into its place.
      const fold = { xPercent: wide ? -26 : 0, yPercent: wide ? 12 : -8, scale: 0.4, autoAlpha: 0 };
      tl.fromTo(q('[data-review]'), fold, { xPercent: 0, yPercent: 0, scale: 1, autoAlpha: 1, duration: 0.32, ease: 'power3.out' }, 1.66)
        .to(q('[data-goal], [data-tasks]'), { opacity: 0.22, duration: 0.25 }, 1.66)
        .to(q('[data-approve]'), { scale: 0.9, duration: 0.06 }, 2.2)
        .to(q('[data-approve]'), { scale: 1, duration: 0.1, ease: 'back.out(3)' }, 2.26)
        .to(q('[data-approved]'), { autoAlpha: 1, duration: 0.06 }, 2.24)
        .to(q('[data-review]'), { ...fold, duration: 0.26, ease: 'power2.in' }, 2.48)
        .to(q('[data-goal], [data-tasks]'), { opacity: 1, duration: 0.22 }, 2.56)
        .to(q('[data-due]'), { autoAlpha: 0, duration: 0.08 }, 2.68)
        .to(q('[data-done]'), { autoAlpha: 1, duration: 0.1 }, 2.7);

      // 4. The news runs back up the thread, and the goal passes today.
      tl.set(q('[data-pulse]'), { autoAlpha: 1 }, 2.8)
        .fromTo(q('[data-pulse]'), { strokeDashoffset: -1 }, { strokeDashoffset: 0.14, duration: 0.34, ease: 'power1.in', immediateRender: false }, 2.8)
        .set(q('[data-pulse]'), { autoAlpha: 0 }, 3.14)
        .fromTo(q('[data-bar]'), { width: '40%' }, { width: '70%', duration: 0.42, immediateRender: false }, 3.12)
        .to(q('[data-count]'), { textContent: 70, snap: { textContent: 1 }, duration: 0.42 }, 3.12)
        .to(q('[data-pages]'), { textContent: 7, snap: { textContent: 1 }, duration: 0.42 }, 3.12)
        .to(q('[data-green], [data-track]'), { autoAlpha: 1, duration: 0.1 }, 3.36)
        .to(q('[data-risk]'), { autoAlpha: 0, duration: 0.08 }, 3.34)
        .to({}, { duration: 0.01 }, LENGTH - 0.01);
    });
    return () => mm.revert();
  }, [calm]);

  return (
    <section ref={root} id="how" data-tone="paper" className={`ws-light ws-lp-paper relative scroll-mt-0 text-fg ${calm ? '' : 'h-[520svh]'}`}>
      <div className={`ws-how ${calm ? 'ws-how-calm' : 'sticky top-0 h-[100svh] overflow-hidden'}`}>
        <div className="ws-how-steps">
          <span className="ws-how-rail" aria-hidden="true"><span data-line /></span>
          <ol>
            {STEPS.map(([title, line]) => (
              <li key={title} data-step>
                <h2 className="ws-lp-title ws-how-title ws-lp-mask"><span data-slide className="block">{title}</span></h2>
                <p className="ws-lp-mask !mt-1 text-lead text-fg-2" data-text><span data-slide className="block">{line}</span></p>
              </li>
            ))}
          </ol>
        </div>
        <StoryScene />
      </div>
    </section>
  );
}
