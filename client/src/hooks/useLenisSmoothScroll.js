import { useEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import Lenis from 'lenis';

export function useLenisSmoothScroll(containerRef) {
  const lenisRef = useRef(null);
  const location = useLocation();

  useEffect(() => {
    const wrapper = containerRef?.current;
    if (!wrapper) return;

    // People who ask for reduced motion get the browser's native scrolling.
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;

    const lenis = new Lenis({
      wrapper: wrapper,
      content: wrapper.firstElementChild || undefined,
      duration: 1.2,
      easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
      orientation: 'vertical',
      gestureOrientation: 'vertical',
      smoothWheel: true,
      wheelMultiplier: 1,
      touchMultiplier: 1.8,
      prevent: (node) => node.hasAttribute?.('data-lenis-prevent') || !!node.closest?.('[data-lenis-prevent]'),
    });

    lenisRef.current = lenis;

    let animationFrameId;

    function raf(time) {
      lenis.raf(time);
      animationFrameId = requestAnimationFrame(raf);
    }

    animationFrameId = requestAnimationFrame(raf);

    return () => {
      if (animationFrameId) cancelAnimationFrame(animationFrameId);
      lenis.destroy();
      lenisRef.current = null;
    };
  }, [containerRef]);

  // Reset scroll position on route change
  useEffect(() => {
    if (lenisRef.current) {
      lenisRef.current.scrollTo(0, { immediate: true });
    } else if (containerRef?.current) {
      containerRef.current.scrollTop = 0;
    }
  }, [location.pathname, containerRef]);

  return lenisRef;
}

export default useLenisSmoothScroll;
