import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import Lenis from 'lenis';
import { Plus } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { Loader, Logo } from '../components/Brand';
import Ending from '../components/landing/Ending';
import Footer from '../components/landing/Footer';
import Pocket from '../components/landing/Pocket';
import Proof from '../components/landing/Proof';
import Reel from '../components/landing/Reel';
import Story from '../components/landing/Story';
import ThreadHero from '../components/landing/ThreadHero';
import { gsap, prefersCalm, ScrollTrigger } from '../components/landing/motion';

const QUESTIONS = [
  ['Is it free?', 'Yes. Everything is free right now, with no card.'],
  ['How does my team join?', 'Send them one link from People. They sign in, then you accept each person.'],
  ['Who sees our work?', 'Only people in your company, and their role decides how much. A customer sees one page, only when you send it.'],
];

const HEADER = {
  dark: 'bg-canvas text-fg',
  paper: 'bg-[#f2f1ee] text-[#14161a]',
  linen: 'bg-[#d0c8bb] text-[#14161a]',
  red: 'bg-accent text-white',
};

/** A saved session, or a Google sign-in landing back here: wait for it instead of flashing the page. */
const mayBeSignedIn = () => {
  if (/access_token=|[?&]code=/.test(window.location.hash + window.location.search)) return true;
  try { return Object.keys(localStorage).some((key) => key.startsWith('sb-') && key.endsWith('-auth-token')); } catch { return false; }
};

function Landing() {
  const page = useRef(null);
  const lenis = useRef(null);
  const [calm] = useState(prefersCalm);
  const [tone, setTone] = useState('dark');
  const [top, setTop] = useState(true);

  // The page has its own colours, so the browser bar follows it and not the saved app theme.
  useEffect(() => {
    const meta = document.querySelector('meta[name="theme-color"]');
    const before = meta?.getAttribute('content');
    meta?.setAttribute('content', '#0b0c0f');
    return () => { if (before) meta?.setAttribute('content', before); };
  }, []);

  useLayoutEffect(() => {
    const el = page.current;
    // Wheel smoothing for a mouse only. Touch keeps the phone's own scrolling.
    let tick;
    if (!calm && window.matchMedia('(pointer: fine)').matches) {
      lenis.current = new Lenis({ wrapper: el, content: el.firstElementChild, lerp: 0.11 });
      lenis.current.on('scroll', ScrollTrigger.update);
      tick = (time) => lenis.current.raf(time * 1000);
      gsap.ticker.add(tick);
    }
    const ctx = gsap.context(() => {
      gsap.utils.toArray('[data-tone]').forEach((section) => {
        ScrollTrigger.create({ trigger: section, scroller: el, start: 'top 32px', end: 'bottom 32px', onToggle: (self) => { if (self.isActive) setTone(section.dataset.tone); } });
      });
      ScrollTrigger.create({ scroller: el, start: 0, end: 'max', onUpdate: (self) => setTop(self.scroll() < 40) });
    }, el);
    // The pictures and the font change heights as they arrive.
    document.fonts?.ready.then(() => ScrollTrigger.refresh());
    return () => {
      ctx.revert();
      if (tick) gsap.ticker.remove(tick);
      lenis.current?.destroy();
      lenis.current = null;
    };
  }, [calm]);

  const jump = (id) => (e) => {
    e.preventDefault();
    const target = document.getElementById(id);
    if (lenis.current) lenis.current.scrollTo(target, { duration: 1.6 });
    else target.scrollIntoView({ behavior: calm ? 'auto' : 'smooth' });
  };

  return (
    // The document never scrolls (see index.css), so the page scrolls itself.
    <div id="ws-page" ref={page} className="ws-dark fixed inset-0 overflow-y-auto overflow-x-hidden bg-canvas text-fg">
      <div id="ws-top">
        <header data-on={top ? undefined : tone} className={`sticky top-0 z-30 -mb-16 transition-colors duration-300 ${top ? 'text-fg' : HEADER[tone]}`}>
          <div className="ws-lp-wrap flex h-16 items-center gap-3 lg:gap-9">
            <Link to="/" className="flex h-11 items-center" aria-label="Goalstrand">
              <Logo className="h-[1.125rem] sm:h-[1.375rem]" />
            </Link>
            <nav aria-label="Page" className="hidden gap-7 text-base lg:flex">
              <a href="#how" onClick={jump('how')} className="underline-offset-4 hover:underline">How it works</a>
              <a href="#customers" onClick={jump('customers')} className="underline-offset-4 hover:underline">Customers</a>
              <a href="#screens" onClick={jump('screens')} className="underline-offset-4 hover:underline">Screens</a>
              <a href="#phone" onClick={jump('phone')} className="underline-offset-4 hover:underline">Phone</a>
            </nav>
            <div className="ml-auto flex items-center gap-1 whitespace-nowrap">
              <Link to="/login" className="flex h-11 items-center px-2 text-sm underline-offset-4 hover:underline sm:px-3 lg:text-base">Sign in</Link>
              <Link to="/register" className={`flex h-10 items-center rounded-full px-3.5 text-sm lg:text-base sm:px-5 font-medium transition-colors ${tone === 'red' && !top ? 'bg-white text-[#14161a]' : 'bg-accent text-white hover:bg-[#a32739]'}`}>Start free</Link>
            </div>
          </div>
        </header>

        <main>
          <ThreadHero calm={calm} onMore={jump('how')} />
          <Story calm={calm} />
          <Proof calm={calm} />
          <Reel calm={calm} />
          <Pocket calm={calm} />
          <section id="questions" data-tone="paper" className="ws-light scroll-mt-16 ws-lp-paper py-20 text-fg lg:py-28">
            <div className="ws-lp-wrap">
              {QUESTIONS.map(([question, answer]) => (
                <details key={question} className="group border-b border-[#14161a]/15 first:border-t" onToggle={() => ScrollTrigger.refresh()}>
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-6 py-6 font-display text-sub leading-tight font-medium tracking-[-0.02em] lg:py-8 [&::-webkit-details-marker]:hidden">
                    {question}
                    <Plus className="h-7 w-7 shrink-0 text-accent transition-transform duration-300 group-open:rotate-45" strokeWidth={1.5} aria-hidden="true" />
                  </summary>
                  <p className="max-w-[52ch] pb-8 text-lead leading-relaxed">{answer}</p>
                </details>
              ))}
            </div>
          </section>
          <Ending calm={calm} />
        </main>

        <Footer calm={calm} jump={jump} />
      </div>
    </div>
  );
}

export default function LandingPage() {
  const { user, loading } = useAuth();
  const [waiting] = useState(mayBeSignedIn);
  if (user) return <Navigate to="/dashboard" replace />;
  if (loading && waiting) return <Loader fullScreen label="Loading Goalstrand" />;
  return <Landing />;
}
