import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

gsap.registerPlugin(ScrollTrigger);

/** The landing page scrolls inside this element, not the document. An element and not a selector,
 *  because GSAP looks selectors up inside each section. */
export const getScroller = () => document.getElementById('ws-page');

export const prefersCalm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export { gsap, ScrollTrigger };
