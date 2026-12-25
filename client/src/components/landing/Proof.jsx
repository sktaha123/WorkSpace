import { useLayoutEffect, useRef } from 'react';
import { gsap, getScroller } from './motion';

/** What the customer gets. The phone shows the real page with example data, and the link opens it. */
export default function Proof({ calm }) {
  const root = useRef(null);

  useLayoutEffect(() => {
    if (calm) return undefined;
    const ctx = gsap.context(() => {
      gsap.fromTo('[data-proof]', { y: 200, rotateZ: 7 }, { y: 0, rotateZ: 2, ease: 'power1.out', scrollTrigger: { trigger: root.current, scroller: getScroller(), start: 'top bottom', end: 'center center', scrub: true } });
    }, root);
    return () => ctx.revert();
  }, [calm]);

  return (
    <section ref={root} id="customers" data-tone="dark" className="relative scroll-mt-16 overflow-clip py-24 lg:py-32">
      <div className="ws-lp-grain absolute inset-0" aria-hidden="true" />
      <div className="ws-lp-wrap relative grid items-center gap-14 lg:grid-cols-[6fr_5fr]">
        <div>
          <h2 className="ws-lp-title">Show your customer it is done.</h2>
          <p className="mt-4 max-w-[36ch] text-lead leading-snug">Your team takes a photo. You approve it. Your customer opens this page and says if it is fine.</p>
          <a href="/r/example" className="ws-lp-button mt-8">Open the example</a>
        </div>
        <img data-proof src="/landing/phone-customer.webp" alt="The page a customer gets: before and after photos of an air conditioner, who repaired it, and the question if everything is fine" width="780" height="1688" loading="lazy" className="ws-lp-phone mx-auto h-auto w-[72%] max-w-[330px]" />
      </div>
    </section>
  );
}
