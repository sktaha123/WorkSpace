import { useLayoutEffect, useRef } from 'react';
import { gsap, getScroller } from './motion';

const SCREENS = [['home', 'Home'], ['reports', 'Reports'], ['projects', 'Projects'], ['time', 'Attendance'], ['people', 'People'], ['chat', 'Chat']];

/** Scrolling down runs the screens past sideways, on every device. With calm motion they are swiped instead. */
export default function Reel({ calm }) {
  const root = useRef(null);

  useLayoutEffect(() => {
    if (calm) return undefined;
    const ctx = gsap.context(() => {
      const track = root.current.querySelector('[data-reel]');
      const run = gsap.to(track, { x: () => -(track.offsetWidth - window.innerWidth), ease: 'none', scrollTrigger: { trigger: root.current, scroller: getScroller(), start: 'top top', end: 'bottom bottom', scrub: true, invalidateOnRefresh: true } });
      gsap.utils.toArray('[data-frame]').forEach((frame) => {
        const pass = () => ({ trigger: frame, scroller: getScroller(), containerAnimation: run, start: 'left right', end: 'left 35%', scrub: true });
        gsap.fromTo(frame.querySelector('[data-name]'), { xPercent: 45 }, { xPercent: 0, ease: 'none', scrollTrigger: pass() });
        gsap.fromTo(frame.querySelector('img'), { xPercent: -5, scale: 1.1 }, { xPercent: 0, scale: 1, ease: 'none', scrollTrigger: pass() });
      });
    }, root);
    return () => ctx.revert();
  }, [calm]);

  return (
    <section ref={root} id="screens" data-tone="dark" className={`relative scroll-mt-16 ${calm ? '' : 'h-[380svh] lg:h-[460svh]'}`}>
      <div className={`flex flex-col justify-center ${calm ? 'py-24' : 'sticky top-0 h-[100svh] overflow-hidden pt-12'}`}>
        <div data-reel className={`flex px-5 sm:px-8 ${calm ? 'w-full snap-x snap-mandatory scroll-px-5 gap-5 overflow-x-auto' : 'w-max items-end gap-9 will-change-transform lg:gap-[7vw] lg:px-[max(2rem,calc((100vw-1240px)/2+2rem))]'}`}>
          <h2 className="ws-lp-title w-[72vw] max-w-[420px] shrink-0 snap-start self-center lg:w-[31vw] lg:max-w-none">Your whole day, in one place.</h2>
          {SCREENS.map(([image, name]) => (
            <figure key={image} data-frame className="w-[max(170px,min(78vw,420px,(100svh-210px)*0.78))] shrink-0 snap-start lg:w-[min(60vw,104svh)] lg:max-w-none">
              <figcaption data-name className="mb-4 font-display font-medium text-sub leading-tight tracking-[-0.025em]">{name}</figcaption>
              <div className="overflow-hidden rounded-xl border border-line-strong">
                <picture>
                  <source media="(min-width: 1024px)" srcSet={`/landing/${image}.webp`} width="2000" height="1250" />
                  <img src={`/landing/m-${image}.webp`} width="780" height="1000" alt={`The ${name} screen with example data`} loading="lazy" className="block h-auto w-full" />
                </picture>
              </div>
            </figure>
          ))}
          {calm && <span className="w-px shrink-0" aria-hidden="true" />}
        </div>
      </div>
    </section>
  );
}
