import { useRef, useState } from 'react';
import { Pause, Play } from 'lucide-react';
import { Mark } from '../Brand';
import TiltStage from './TiltStage';
import { People, Projects, Review, Tasks, Team } from './tourVisuals';

// Every sentence here describes something the product does today.
const SLIDES = [
  {
    id: 'progress',
    tab: 'Projects',
    title: 'Know where every project stands',
    text: 'The bar is the work done. The marker is the time passed. A bar short of its marker is running late.',
    visual: Projects,
    lights: ['--ws-glow-a', '--ws-glow-b'],
  },
  {
    id: 'people',
    tab: 'People',
    title: 'Put the right people on it',
    text: 'Add people one at a time or a whole department, and see who is working on what.',
    visual: People,
    lights: ['--ws-glow-e', '--ws-glow-d'],
  },
  {
    id: 'tasks',
    tab: 'Tasks',
    title: 'Give every task an owner and a date',
    text: 'Each person sees their own work. Managers see what is overdue before it becomes a surprise.',
    visual: Tasks,
    lights: ['--ws-glow-b', '--ws-glow-c'],
  },
  {
    id: 'review',
    tab: 'Review',
    title: 'Check work before it counts',
    text: 'Finished tasks can go to a manager, with proof, to approve or send back.',
    visual: Review,
    lights: ['--ws-glow-f', '--ws-glow-e'],
  },
  {
    id: 'team',
    tab: 'Team',
    title: 'Keep the team in the same place',
    text: 'Company goals, attendance, leave and chat sit next to the projects.',
    visual: Team,
    lights: ['--ws-glow-d', '--ws-glow-a'],
  },
];

/**
 * The half of the sign-in screen that says what WorkSphere is: a fixed headline, then a short
 * walk through how it works. It advances on its own, and stops while the pointer or keyboard is
 * on it, when paused, and entirely for people who asked for reduced motion.
 */
export default function ProductTour() {
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [held, setHeld] = useState(false); // pointer or keyboard is on the slides
  const [still] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches);

  const [direction, setDirection] = useState(1); // which side the next card swings in from
  const swipe = useRef(null);

  const go = (next) => {
    setDirection(next < index ? -1 : 1);
    setIndex((next + SLIDES.length) % SLIDES.length);
  };
  // Touch screens have no hover or arrows: a sideways drag changes the slide.
  const swipeStart = (e) => { swipe.current = e.pointerType === 'mouse' ? null : { x: e.clientX, y: e.clientY }; };
  const swipeEnd = (e) => {
    if (!swipe.current) return;
    const dx = e.clientX - swipe.current.x;
    const dy = e.clientY - swipe.current.y;
    swipe.current = null;
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy)) go(index + (dx < 0 ? 1 : -1));
  };
  const onKeyDown = (e) => {
    if (e.key === 'ArrowRight') go(index + 1);
    if (e.key === 'ArrowLeft') go(index - 1);
  };
  const slide = SLIDES[index];
  const Visual = slide.visual;
  const control = 'flex h-8 w-8 items-center justify-center rounded-lg border border-line text-fg-3 transition-colors hover:border-line-strong hover:text-fg';

  return (
    <aside id="how-it-works" className="ws-auth-aside relative order-2 overflow-hidden border-t border-line bg-surface-2/40 lg:order-1 lg:border-r lg:border-t-0">
      {/* One wash of light per slide; they cross-fade, so the room changes colour as you move on. */}
      {SLIDES.map((entry, i) => (
        <div
          key={entry.id}
          aria-hidden="true"
          className={`ws-tour-light ${i === index ? 'opacity-100' : 'opacity-0'}`}
          style={{ '--light-a': `var(${entry.lights[0]})`, '--light-b': `var(${entry.lights[1]})` }}
        />
      ))}

      <div className="ws-tour-column relative mx-auto flex h-full w-full max-w-xl flex-col justify-center px-6 py-10 lg:px-12 [@media(max-height:760px)]:py-5">
        {/* On smaller screens the headline sits above the form instead (AuthLayout). */}
        <div className="hidden lg:block">
          <p className="flex items-center gap-2 text-fg">
            <Mark className="w-7" />
            <span className="text-sm font-semibold tracking-tight">WorkSphere</span>
          </p>
          <h2 className="mt-5 text-balance text-3xl font-semibold leading-tight tracking-tight text-fg xl:text-4xl [@media(max-height:760px)]:mt-3 [@media(max-height:760px)]:!text-2xl">
            Run your company’s projects in one place.
          </h2>
          <p className="mt-3 max-w-md text-sm text-fg-2 [@media(max-height:760px)]:hidden">
            See every project, who is on it, what they are doing and how far along it is.
          </p>
        </div>

        <section
          aria-roledescription="carousel"
          aria-label="How WorkSphere helps"
          className="mt-4 lg:mt-11 lg:[@media(max-height:760px)]:mt-6"
          onKeyDown={onKeyDown}
          onPointerEnter={(e) => { if (e.pointerType === 'mouse') setHeld(true); }}
          onPointerLeave={() => setHeld(false)}
          onFocus={(e) => { if (e.target.matches(':focus-visible')) setHeld(true); }}
          onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setHeld(false); }}
        >
          <div key={slide.id} className="ws-slide touch-pan-y" style={{ '--dir': direction }} onPointerDown={swipeStart} onPointerUp={swipeEnd} onPointerCancel={() => { swipe.current = null; }} role="group" aria-roledescription="slide" aria-label={`${index + 1} of ${SLIDES.length}`}>
            <div className="flex min-h-[336px] flex-col justify-center [@media(max-height:760px)]:min-h-[270px]">
              <TiltStage><Visual /></TiltStage>
            </div>
            <div className="mt-7 min-h-[68px] [@media(max-height:760px)]:mt-5">
              <h3 className="text-lg font-semibold tracking-tight text-fg">{slide.title}</h3>
              <p className="mt-1 text-sm text-fg-2">{slide.text}</p>
            </div>
          </div>

          <div className="mt-4 flex items-end gap-3">
            <div className="grid flex-1 grid-cols-5 gap-1.5">
              {SLIDES.map((entry, i) => (
                <button
                  key={entry.id}
                  type="button"
                  onClick={() => go(i)}
                  aria-label={`Show: ${entry.title}`}
                  aria-current={i === index || undefined}
                  className="group min-w-0 py-1.5 text-left"
                >
                  <span className="block h-[3px] overflow-hidden rounded-full bg-surface-3 group-hover:bg-line-strong">
                    {i < index && <span className="block h-full bg-fg-3" />}
                    {i === index && (
                      // The filling bar is also the timer: when it is full, the next slide shows.
                      <span
                        className={`block h-full bg-accent-text ${still ? '' : 'ws-tour-progress'}`}
                        style={{ animationPlayState: paused || held ? 'paused' : 'running' }}
                        onAnimationEnd={still ? undefined : () => go(index + 1)}
                      />
                    )}
                  </span>
                  <span className={`mt-1.5 block truncate text-[11px] ${i === index ? 'font-medium text-fg' : 'text-fg-3 group-hover:text-fg-2'}`}>{entry.tab}</span>
                </button>
              ))}
            </div>
            {!still && (
              <button type="button" className={control} onClick={() => setPaused((value) => !value)} aria-label={paused ? 'Play slides' : 'Pause slides'}>
                {paused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
              </button>
            )}
          </div>
        </section>
      </div>
    </aside>
  );
}
