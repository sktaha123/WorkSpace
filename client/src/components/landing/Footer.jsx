import { useLayoutEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUp } from 'lucide-react';
import { Logo, Mark } from '../Brand';
import { gsap, getScroller } from './motion';

const link = 'inline-flex min-h-11 items-center text-fg underline-offset-4 hover:underline lg:min-h-9';

/** Links, then the name as one wide logo in the brand red. It rises into place at the end of the page. */
export default function Footer({ calm, jump }) {
  const root = useRef(null);

  useLayoutEffect(() => {
    if (calm) return undefined;
    const ctx = gsap.context(() => {
      gsap.from('[data-wordmark]', { yPercent: 55, ease: 'none', scrollTrigger: { trigger: root.current, scroller: getScroller(), start: 'top bottom', end: 'bottom bottom', scrub: true } });
    }, root);
    return () => ctx.revert();
  }, [calm]);

  return (
    <footer ref={root} data-tone="dark" className="relative overflow-clip">
      <div className="ws-lp-grain absolute inset-0" aria-hidden="true" />
      <div className="ws-lp-wrap relative">
        <div className="grid grid-cols-2 gap-x-6 gap-y-10 border-t border-line-strong pt-12 text-base lg:grid-cols-[1fr_auto_auto] lg:gap-x-24 lg:pt-16">
          <div className="col-span-2 lg:col-span-1">
            <Mark className="w-11" />
            <p className="mt-5 max-w-[22ch] text-balance font-display text-2xl font-medium leading-tight tracking-[-0.02em]">Goals and daily work, in one place.</p>
          </div>
          <nav aria-label="On this page">
            <p className="mb-2 text-base text-fg-2">On this page</p>
            <ul>
              {[['how', 'How it works'], ['screens', 'Screens'], ['customers', 'Customers'], ['phone', 'Phone'], ['questions', 'Questions']].map(([id, name]) => (
                <li key={id}><a href={`#${id}`} onClick={jump(id)} className={link}>{name}</a></li>
              ))}
            </ul>
          </nav>
          <nav aria-label="Account">
            <p className="mb-2 text-base text-fg-2">Account</p>
            <ul>
              <li><Link to="/register" className={link}>Create account</Link></li>
              <li><Link to="/login" className={link}>Sign in</Link></li>
              <li><Link to="/forgot-password" className={link}>Reset password</Link></li>
              <li><Link to="/privacy" className={link}>Privacy</Link></li>
              <li><Link to="/terms" className={link}>Terms</Link></li>
            </ul>
          </nav>
        </div>
        <div className="mt-10 flex items-center justify-between text-base text-fg-2 lg:mt-16">
          <span>© {new Date().getFullYear()} Goalstrand</span>
          <a href="#ws-top" onClick={jump('ws-top')} className={`${link} gap-2`}>Back to top <ArrowUp className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" /></a>
        </div>
      </div>
      <div className="ws-lp-wrap relative overflow-clip pb-8 pt-10 lg:pb-12 lg:pt-14" aria-hidden="true">
        <div data-wordmark className="ws-lp-wordmark"><Logo large className="h-auto w-full" /></div>
      </div>
    </footer>
  );
}
