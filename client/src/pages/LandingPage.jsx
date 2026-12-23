import { useEffect, useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { Plus } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { Loader, Mark } from '../components/Brand';
import PaceHero from '../components/landing/PaceHero';
import Screens from '../components/landing/Screens';
import Story from '../components/landing/Story';

const WRAP = 'mx-auto w-full max-w-[1240px] px-5 sm:px-8';

const ROLES = [
  { who: 'Owners and admins', text: 'Set the company goals, bring people in and read the reports.' },
  { who: 'Managers', text: 'Run projects, hand out tasks, review finished work and decide on leave.' },
  { who: 'Employees', text: 'See their own tasks and projects, check in on their numbers and mark their day.' },
];

const QUESTIONS = [
  ['Is it really free?', 'Yes. Everything in WorkSphere is free right now, and we do not ask for a card.'],
  ['How do I add my team?', 'Create a workspace, then open People and invite each person by name or username. They need a WorkSphere account first, which is free too.'],
  ['Who can see our work?', 'Goals, tasks and reviews are only open to people in your workspace, and their role decides what they can change.'],
  ['We have never set goals like this. Where do we start?', 'With one company goal and one number that tells you it worked. Add a project for it, give out the first few tasks, and leave the rest until you need it.'],
  ['Do I need to install anything?', 'No. It runs in the browser. On a phone you can add it to your home screen and open it like any other app.'],
];

/** A saved session, or a Google sign-in landing back here: wait for it instead of flashing the page. */
const mayBeSignedIn = () => {
  if (/access_token=|[?&]code=/.test(window.location.hash + window.location.search)) return true;
  try { return Object.keys(localStorage).some((key) => key.startsWith('sb-') && key.endsWith('-auth-token')); } catch { return false; }
};

const jump = (id) => (e) => {
  e.preventDefault();
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  document.getElementById(id)?.scrollIntoView({ behavior: calm ? 'auto' : 'smooth' });
};

const StartButton = ({ className = '' }) => (
  <Link to="/register" className={`inline-flex h-12 items-center justify-center rounded-lg px-6 text-base font-medium transition-colors ${className}`}>Start free</Link>
);

export default function LandingPage() {
  const { user, loading } = useAuth();
  const [waiting] = useState(mayBeSignedIn);

  // The page has its own colours, so the browser bar follows it and not the saved app theme.
  useEffect(() => {
    const meta = document.querySelector('meta[name="theme-color"]');
    const before = meta?.getAttribute('content');
    meta?.setAttribute('content', '#0b0c0f');
    return () => { if (before) meta?.setAttribute('content', before); };
  }, []);

  if (user) return <Navigate to="/dashboard" replace />;
  if (loading && waiting) return <Loader fullScreen label="Loading WorkSphere" />;

  return (
    // The document never scrolls (see index.css), so the page scrolls itself.
    <div id="ws-page" className="ws-dark fixed inset-0 overflow-y-auto overflow-x-hidden bg-canvas text-fg">
      <header className="sticky top-0 z-30 bg-canvas">
        <div className={`${WRAP} flex h-16 items-center gap-8`}>
          <Link to="/" className="flex items-center gap-2.5" aria-label="WorkSphere">
            <Mark className="w-8" />
            <span className="text-[17px] font-semibold tracking-tight">WorkSphere</span>
          </Link>
          <nav aria-label="Page" className="hidden gap-7 text-sm text-fg-2 lg:flex">
            <a href="#how" onClick={jump('how')} className="hover:text-fg">How it works</a>
            <a href="#screens" onClick={jump('screens')} className="hover:text-fg">What is inside</a>
            <a href="#phone" onClick={jump('phone')} className="hover:text-fg">On your phone</a>
            <a href="#questions" onClick={jump('questions')} className="hover:text-fg">Questions</a>
          </nav>
          <div className="ml-auto flex items-center gap-1">
            <Link to="/login" className="flex h-11 items-center px-3 text-sm text-fg-2 hover:text-fg">Sign in</Link>
            <Link to="/register" className="flex h-10 items-center rounded-lg bg-accent px-4 text-sm font-medium text-accent-fg hover:bg-[var(--ws-accent-hover)]">Start free</Link>
          </div>
        </div>
      </header>

      <main>
        <section className={`${WRAP} pb-24 pt-12 lg:pb-32 lg:pt-20`}>
          <h1 className="max-w-[15ch] text-balance text-[44px] font-semibold leading-[1.04] tracking-[-0.035em] sm:text-6xl lg:max-w-none lg:text-[clamp(60px,5.9vw,88px)]">Know where the work stands without asking.</h1>
          <div className="mt-7 lg:mt-9 lg:flex lg:items-end lg:justify-between lg:gap-16">
            <p className="max-w-[54ch] text-[17px] leading-relaxed text-fg-2 lg:text-xl lg:leading-relaxed">WorkSphere ties your company goals to projects, daily tasks and approvals. Open it and see what is keeping pace, what is late and what needs you.</p>
            <div className="mt-8 shrink-0 lg:mt-0">
              <div className="flex flex-col gap-3 sm:flex-row">
                <StartButton className="bg-accent text-accent-fg hover:bg-[var(--ws-accent-hover)]" />
                <a href="#how" onClick={jump('how')} className="inline-flex h-12 items-center justify-center rounded-lg px-5 text-base text-fg-2 hover:text-fg max-sm:border max-sm:border-line-strong">See how it works</a>
              </div>
              <p className="mt-3 text-[13px] text-fg-3 max-sm:text-center">Free to use. No card needed.</p>
            </div>
          </div>
          <PaceHero />
        </section>

        <section id="how" className="ws-light scroll-mt-16 bg-canvas py-20 text-fg lg:pb-0 lg:pt-32">
          <div className={WRAP}>
            <h2 className="max-w-[18ch] text-4xl font-semibold leading-[1.08] tracking-[-0.03em] text-balance lg:text-6xl">Follow one pricing page from idea to done.</h2>
            <p className="mt-5 max-w-[56ch] text-base leading-relaxed text-fg-2 lg:text-lg">Every screen here is the real app, filled with an example company.</p>
            <Story />
          </div>
        </section>

        <section id="screens" className="scroll-mt-16 py-20 lg:py-32">
          <div className={WRAP}>
            <h2 className="max-w-[18ch] text-4xl font-semibold leading-[1.08] tracking-[-0.03em] text-balance lg:text-6xl">The rest of the working day is in here too.</h2>
            <Screens />
          </div>
        </section>

        <section id="phone" className="scroll-mt-16 overflow-hidden bg-accent text-white">
          <div className={`${WRAP} lg:grid lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] lg:items-center lg:gap-x-16`}>
            <div className="pb-12 pt-20 lg:py-32">
              <h2 className="max-w-[14ch] text-4xl font-semibold leading-[1.08] tracking-[-0.03em] text-balance lg:text-6xl">On a phone it behaves like an app.</h2>
              <p className="mt-5 max-w-[44ch] text-base leading-relaxed text-white/85 lg:text-lg">Your tabs are under your thumb and tasks open in a sheet you can close with one tap. Start a task, tick off a step or approve work while you are away from your desk.</p>
              <p className="mt-4 max-w-[44ch] text-base leading-relaxed text-white/85 lg:text-lg">Add it to your home screen from the browser. There is nothing to download.</p>
            </div>
            <div className="flex h-[360px] justify-center gap-4 sm:h-[520px] sm:gap-5 lg:h-[640px] lg:justify-end lg:gap-7">
              {[['phone-task', 'A task open on a phone: stage, owner, due date and steps', ''], ['phone-goals', 'The Goals screen on a phone', 'mt-12 lg:mt-24']].map(([name, alt, offset]) => (
                <img key={name} src={`/landing/${name}.webp`} alt={alt} width="780" height="1688" loading="lazy" className={`h-auto w-[calc(50%-8px)] max-w-[210px] shrink-0 self-start rounded-[26px] border-[5px] border-[#0b0c0f] sm:w-[260px] sm:max-w-none sm:rounded-[32px] lg:w-[290px] lg:rounded-[42px] lg:border-8 ${offset}`} />
              ))}
            </div>
          </div>
        </section>

        <section className={`${WRAP} py-20 lg:py-32`}>
          <h2 className="max-w-[20ch] text-4xl font-semibold leading-[1.08] tracking-[-0.03em] text-balance lg:text-6xl">People only see what they need.</h2>
          <dl className="mt-10 lg:mt-14">
            {ROLES.map((role) => (
              <div key={role.who} className="border-t border-line py-6 lg:grid lg:grid-cols-[minmax(0,4fr)_minmax(0,7fr)] lg:gap-x-20 lg:py-8">
                <dt className="text-xl font-medium tracking-tight lg:text-2xl">{role.who}</dt>
                <dd className="mt-2 text-base leading-relaxed text-fg-2 lg:mt-0 lg:text-xl lg:leading-relaxed">{role.text}</dd>
              </div>
            ))}
          </dl>
        </section>

        <section id="questions" className={`${WRAP} scroll-mt-16 pb-20 lg:grid lg:grid-cols-[minmax(0,4fr)_minmax(0,7fr)] lg:gap-x-20 lg:pb-32`}>
          <h2 className="text-4xl font-semibold leading-[1.08] tracking-[-0.03em] lg:text-5xl">Questions</h2>
          <div className="mt-8 border-b border-line lg:mt-0">
            {QUESTIONS.map(([question, answer]) => (
              <details key={question} className="group border-t border-line">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-6 py-5 text-[17px] font-medium [&::-webkit-details-marker]:hidden">
                  {question}
                  <Plus className="h-5 w-5 shrink-0 text-fg-3 transition-transform duration-200 group-open:rotate-45" aria-hidden="true" />
                </summary>
                <p className="max-w-[62ch] pb-6 text-base leading-relaxed text-fg-2">{answer}</p>
              </details>
            ))}
          </div>
        </section>

        <section className="ws-light bg-canvas text-fg">
          <div className={`${WRAP} py-20 lg:flex lg:items-end lg:justify-between lg:gap-16 lg:py-28`}>
            <h2 className="max-w-[13ch] text-[44px] font-semibold leading-[1.04] tracking-[-0.035em] lg:text-[84px]">Start with one goal.</h2>
            <div className="mt-8 shrink-0 lg:mt-0 lg:pb-3">
              <StartButton className="w-full bg-accent text-accent-fg hover:bg-[var(--ws-accent-hover)] sm:w-auto" />
              <p className="mt-3 text-[13px] text-fg-3 max-sm:text-center">Free to use. No card needed.</p>
            </div>
          </div>
        </section>
      </main>

      <footer className={`${WRAP} flex flex-wrap items-center gap-x-7 gap-y-3 py-10 pb-[max(2.5rem,env(safe-area-inset-bottom))] text-sm text-fg-3`}>
        <span className="mr-auto flex items-center gap-2.5 text-fg-2"><Mark className="w-6" /> WorkSphere</span>
        <Link to="/login" className="hover:text-fg">Sign in</Link>
        <Link to="/register" className="hover:text-fg">Create account</Link>
      </footer>
    </div>
  );
}
