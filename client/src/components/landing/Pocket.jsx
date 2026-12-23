import { useLayoutEffect, useRef } from 'react';
import { gsap, getScroller } from './motion';

/** The phone section, on woven cloth. The two phones turn to face you as they rise. */
export default function Pocket({ calm }) {
  const root = useRef(null);

  useLayoutEffect(() => {
    if (calm) return undefined;
    const ctx = gsap.context(() => {
      const scrollTrigger = { trigger: root.current, scroller: getScroller(), start: 'top bottom', end: 'bottom bottom', scrub: true };
      gsap.fromTo('[data-phone="a"]', { y: 240, rotateY: 42, rotateZ: -9 }, { y: 0, rotateY: 10, rotateZ: -3, ease: 'power1.out', scrollTrigger });
      gsap.fromTo('[data-phone="b"]', { y: 460, rotateY: -48, rotateZ: 11 }, { y: 0, rotateY: -12, rotateZ: 4, ease: 'power1.out', scrollTrigger: { ...scrollTrigger } });
      gsap.from('[data-pocket]', { yPercent: 150, stagger: 0.1, duration: 1, ease: 'expo.out', scrollTrigger: { trigger: root.current, scroller: getScroller(), start: 'top 55%' } });
    }, root);
    return () => ctx.revert();
  }, [calm]);

  return (
    <section ref={root} id="phone" data-tone="red" className="ws-lp-weave relative scroll-mt-16 overflow-clip text-white">
      <div className="ws-lp-wrap grid gap-14 pt-28 lg:min-h-[100svh] lg:grid-cols-[5fr_6fr] lg:items-center lg:gap-10 lg:pt-0">
        <div>
          <h2 className="font-display font-medium text-[clamp(58px,8.6vw,146px)] leading-[0.96] tracking-[-0.04em]">
            <span className="block overflow-clip"><span data-pocket className="block">Fits in</span></span>
            <span className="block overflow-clip pb-[0.24em]"><span data-pocket className="block">a pocket.</span></span>
          </h2>
          <p className="mt-3 text-lg text-white/90 lg:text-xl">Add it to your home screen. Nothing to download.</p>
        </div>
        <div className="flex h-[400px] justify-center gap-4 [perspective:1500px] sm:h-[560px] sm:gap-8 lg:h-[100svh] lg:items-start lg:pt-[17svh]">
          {[['a', 'phone-task', 'A task open on a phone', ''], ['b', 'phone-goals', 'The Goals screen on a phone', 'mt-14 lg:mt-24']].map(([key, name, alt, offset]) => (
            <img key={key} data-phone={key} src={`/landing/${name}.webp`} alt={alt} width="780" height="1688" loading="lazy" className={`ws-lp-phone h-auto w-[44%] max-w-[330px] shrink-0 self-start ${offset}`} />
          ))}
        </div>
      </div>
    </section>
  );
}
