import { useLayoutEffect, useRef } from 'react';
import { gsap, getScroller } from './motion';

// One app window whose screen changes as you scroll. The red line that wipes it is the same "today"
// line as in the hero. The pictures are the real app with example data.
const STEPS = [
  { image: 'goals', title: 'Set the goal.', line: 'Pick one number to reach. Everyone can see it.', alt: 'The Goals screen: company goals and the goals that support them, each against today.' },
  { image: 'work', title: 'Hand it out.', line: 'Every task gets one owner and one date.', alt: 'The task board: to do, in progress, in review and done.' },
  { image: 'review', title: 'Approve it.', line: 'Check the finished work, or send it back with a note.', alt: 'The Reviews screen: a finished pricing page waiting for approval.' },
  { image: 'result', title: 'Reach the goal.', line: 'See how close you are, and what got you there.', alt: 'One goal at 86 percent, ahead of today, with its key results and the notes from each check-in.' },
];

const Picture = ({ step, ...props }) => (
  <picture {...props}>
    <source media="(min-width: 1024px)" srcSet={`/landing/step-${step.image}.webp`} />
    <img src={`/landing/step-phone-${step.image}.webp`} alt={step.alt} fetchPriority="low" className="h-full w-full bg-canvas object-cover object-top" />
  </picture>
);

export default function Story({ calm }) {
  const root = useRef(null);

  useLayoutEffect(() => {
    if (calm) return undefined;
    const ctx = gsap.context(() => {
      const titles = gsap.utils.toArray('[data-title]');
      const screens = gsap.utils.toArray('[data-screen]');
      gsap.fromTo('[data-window]', { rotateX: 24, y: 160, scale: 0.92 }, { rotateX: 0, y: 0, scale: 1, ease: 'power1.out', scrollTrigger: { trigger: root.current, scroller: getScroller(), start: 'top bottom', end: 'top top', scrub: true } });

      const tl = gsap.timeline({ scrollTrigger: { trigger: root.current, scroller: getScroller(), start: 'top top', end: 'bottom bottom', scrub: true } });
      titles.forEach((title, i) => {
        if (i === 0) return;
        const at = i - 0.45;
        const inner = (el) => el.querySelectorAll('[data-slide]');
        tl.to(inner(titles[i - 1]), { yPercent: -150, autoAlpha: 0, duration: 0.3, ease: 'power2.in', stagger: 0.04 }, at)
          .fromTo(inner(title), { yPercent: 150, autoAlpha: 0 }, { yPercent: 0, autoAlpha: 1, duration: 0.34, ease: 'power3.out', stagger: 0.05 }, at + 0.34)
          .fromTo(screens[i], { clipPath: 'inset(0% 100% 0% 0%)' }, { clipPath: 'inset(0% 0% 0% 0%)', duration: 0.6, ease: 'power1.inOut' }, at)
          .fromTo('[data-edge]', { left: '0%' }, { left: '100%', duration: 0.6, ease: 'power1.inOut', immediateRender: false }, at)
          .set('[data-edge]', { autoAlpha: 1 }, at)
          .set('[data-edge]', { autoAlpha: 0 }, at + 0.6);
      });
      tl.to({}, { duration: 0.45 });
    }, root);
    return () => ctx.revert();
  }, [calm]);

  if (calm) {
    return (
      <section id="how" data-tone="paper" className="ws-light ws-lp-paper scroll-mt-16 py-24 text-fg">
        <ol className="ws-lp-wrap space-y-24">
          {STEPS.map((step) => (
            <li key={step.image}>
              <h2 className="ws-lp-title">{step.title}</h2>
              <p className="mt-3 text-lead leading-snug">{step.line}</p>
              <Picture step={step} className="ws-lp-window mt-8 block aspect-[780/960] max-w-[520px] lg:aspect-[1500/1050] lg:max-w-[1000px]" />
            </li>
          ))}
        </ol>
      </section>
    );
  }

  return (
    <section ref={root} id="how" data-tone="paper" className="ws-light ws-lp-paper relative h-[440svh] text-fg">
      <div className="sticky top-0 flex h-[100svh] flex-col overflow-hidden pt-24 lg:flex-row lg:items-center lg:pt-16">
        <ol className="ws-lp-wrap relative h-[132px] shrink-0 lg:absolute lg:inset-x-0 lg:top-1/2 lg:h-[260px] lg:-translate-y-1/2">
          {STEPS.map((step) => (
            <li key={step.image} data-title className="absolute inset-x-5 top-0 sm:inset-x-8 lg:right-auto lg:w-[30%]">
              <h2 className="ws-lp-title ws-lp-mask"><span data-slide className="block">{step.title}</span></h2>
              <p className="ws-lp-mask !mt-2 text-lead leading-snug lg:!mt-4"><span data-slide className="block">{step.line}</span></p>
            </li>
          ))}
        </ol>
        <div className="mx-5 min-h-0 [perspective:1400px] sm:mx-8 lg:ml-auto lg:mr-[max(2rem,calc((100vw-1400px)/2+2rem))] lg:w-[min(58vw,900px)]">
          <div data-window className="ws-lp-window relative mx-auto aspect-[780/960] max-h-[calc(100svh-250px)] w-full max-w-[520px] origin-top lg:aspect-[1500/1050] lg:max-h-none lg:w-[min(100%,calc(78svh*1.4286))] lg:max-w-none">
            {STEPS.map((step) => <Picture key={step.image} step={step} data-screen className="absolute inset-0 block" />)}
            <span data-edge className="invisible absolute -bottom-4 -top-4 left-0 w-[3px] -translate-x-1/2 bg-accent" aria-hidden="true" />
          </div>
        </div>
      </div>
    </section>
  );
}
