import { useLayoutEffect, useRef } from 'react';
import { gsap, getScroller } from './motion';

const SCREENS = [['home', 'Home'], ['reports', 'Reports'], ['projects', 'Projects'], ['time', 'Attendance'], ['people', 'People'], ['chat', 'Chat']];

/** Desktop: scrolling down runs the screens past sideways. Phones and calm motion: swipe them. */
export default function Reel({ calm }) {
  const root = useRef(null);

  useLayoutEffect(() => {
    if (calm) return undefined;
    const mm = gsap.matchMedia(root);
    mm.add('(min-width: 1024px)', () => {
      const track = root.current.querySelector('[data-reel]');
      const run = gsap.to(track, { x: () => -(track.scrollWidth - window.innerWidth), ease: 'none', scrollTrigger: { trigger: root.current, scroller: getScroller(), start: 'top top', end: 'bottom bottom', scrub: true, invalidateOnRefresh: true } });
      gsap.utils.toArray('[data-frame]').forEach((frame) => {
        gsap.fromTo(frame.querySelector('[data-name]'), { xPercent: 45 }, { xPercent: 0, ease: 'none', scrollTrigger: { trigger: frame, scroller: getScroller(), containerAnimation: run, start: 'left right', end: 'left 12%', scrub: true } });
        gsap.fromTo(frame.querySelector('img'), { xPercent: -5, scale: 1.1 }, { xPercent: 0, scale: 1, ease: 'none', scrollTrigger: { trigger: frame, scroller: getScroller(), containerAnimation: run, start: 'left right', end: 'left 12%', scrub: true } });
      });
    });
    return () => mm.revert();
  }, [calm]);

  return (
    <section ref={root} id="screens" data-tone="dark" className={`relative scroll-mt-16 ${calm ? '' : 'lg:h-[460svh]'}`}>
      <div className={`flex flex-col justify-center py-24 ${calm ? '' : 'lg:sticky lg:top-0 lg:h-[100svh] lg:overflow-hidden lg:py-0 lg:pt-12'}`}>
        <div data-reel className={`flex w-full gap-5 px-5 sm:px-8 ${calm ? 'snap-x snap-mandatory scroll-px-5 overflow-x-auto' : 'snap-x snap-mandatory scroll-px-5 overflow-x-auto max-lg:[scrollbar-width:none] lg:w-max lg:snap-none lg:items-end lg:gap-[7vw] lg:overflow-visible lg:px-[max(2rem,calc((100vw-1240px)/2+2rem))]'}`}>
          <h2 className="ws-lp-title w-[72vw] max-w-[420px] shrink-0 snap-start self-center lg:w-[31vw] lg:max-w-none">Your whole day, in one place.</h2>
          {SCREENS.map(([image, name]) => (
            <figure key={image} data-frame className="w-[74vw] max-w-[340px] shrink-0 snap-start lg:w-[min(60vw,104svh)] lg:max-w-none">
              <figcaption data-name className="mb-4 font-display font-medium text-4xl tracking-[-0.03em] lg:mb-6 lg:text-[clamp(48px,5.6vw,94px)] lg:leading-none">{name}</figcaption>
              <div className="overflow-hidden rounded-xl border border-line-strong">
                <picture>
                  <source media="(min-width: 1024px)" srcSet={`/landing/${image}.webp`} width="2000" height="1250" />
                  <img src={`/landing/m-${image}.webp`} width="780" height="1000" alt={`The ${name} screen with example data`} loading="lazy" className="block h-auto w-full" />
                </picture>
              </div>
            </figure>
          ))}
          <span className="w-px shrink-0" aria-hidden="true" />
        </div>
      </div>
    </section>
  );
}
