import { useState } from 'react';
import { ChevronLeft, ChevronRight, Pause, Play } from 'lucide-react';
import { Mark } from '../Brand';
import { People, Projects, Review, Tasks, Team } from './tourVisuals';

// Every sentence here describes something the product does today.
const SLIDES = [
  {
    id: 'progress',
    title: 'Know where every project stands',
    text: 'The bar is the work done. The marker is the time passed. A bar short of its marker is running late.',
    visual: Projects,
    lights: ['--ws-glow-a', '--ws-glow-b'],
  },
  {
    id: 'people',
    title: 'Put the right people on it',
    text: 'Add people one at a time or a whole department, and see who is working on what.',
    visual: People,
    lights: ['--ws-glow-e', '--ws-glow-d'],
  },
  {
    id: 'tasks',
    title: 'Give every task an owner and a date',
    text: 'Each person sees their own work. Managers see what is overdue before it becomes a surprise.',
    visual: Tasks,
    lights: ['--ws-glow-b', '--ws-glow-c'],
  },
  {
    id: 'review',
    title: 'Check work before it counts',
    text: 'Finished tasks can go to a manager, with proof, to approve or send back.',
    visual: Review,
    lights: ['--ws-glow-f', '--ws-glow-e'],
  },
  {
    id: 'team',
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

  const go = (next) => setIndex((next + SLIDES.length) % SLIDES.length);
  const onKeyDown = (e) => {
    if (e.key === 'ArrowRight') go(index + 1);
    if (e.key === 'ArrowLeft') go(index - 1);
  };
  const slide = SLIDES[index];
  const Visual = slide.visual;
  const control = 'flex h-8 w-8 items-center justify-center rounded-lg border border-line text-fg-3 transition-colors hover:border-line-strong hover:text-fg';

  return (
    <aside className="ws-auth-aside relative order-2 overflow-hidden border-t border-line bg-surface-2/40 lg:order-1 lg:border-r lg:border-t-0">
      {/* One wash of light per slide; they cross-fade, so the room changes colour as you move on. */}
      {SLIDES.map((entry, i) => (
        <div
          key={entry.id}
          aria-hidden="true"
          className={`ws-tour-light ${i === index ? 'opacity-100' : 'opacity-0'}`}
          style={{ '--light-a': `var(${entry.lights[0]})`, '--light-b': `var(${entry.lights[1]})` }}
        />
      ))}

      <div className="relative mx-auto flex h-full w-full max-w-xl flex-col justify-center px-6 py-10 lg:px-10">
        <p className="flex items-center gap-2 text-fg">
          <Mark className="w-7" />
          <span className="text-sm font-semibold tracking-tight">WorkSphere</span>
        </p>
        <h2 className="mt-6 text-balance text-3xl font-semibold leading-tight tracking-tight text-fg xl:text-4xl">
          Run your company’s projects in one place.
        </h2>
        <p className="mt-3 max-w-md text-sm text-fg-2">
          See every project, who is on it, what they are doing and how far along it is.
        </p>

        <section
          aria-roledescription="carousel"
          aria-label="How WorkSphere helps"
          className="mt-8"
          onKeyDown={onKeyDown}
          onPointerEnter={(e) => { if (e.pointerType === 'mouse') setHeld(true); }}
          onPointerLeave={() => setHeld(false)}
          onFocus={(e) => { if (e.target.matches(':focus-visible')) setHeld(true); }}
          onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setHeld(false); }}
        >
          <div key={slide.id} className="animate-fade-in" role="group" aria-roledescription="slide" aria-label={`${index + 1} of ${SLIDES.length}`}>
            <div className="flex min-h-[248px] flex-col justify-center">
              <Visual />
            </div>
            <div className="mt-5 min-h-[76px]">
              <h3 className="text-lg font-semibold tracking-tight text-fg">{slide.title}</h3>
              <p className="mt-1 text-sm text-fg-2">{slide.text}</p>
            </div>
          </div>

          <div className="mt-4 flex items-center gap-3">
            <div className="flex flex-1 gap-1.5">
              {SLIDES.map((entry, i) => (
                <button
                  key={entry.id}
                  type="button"
                  onClick={() => go(i)}
                  aria-label={`Show: ${entry.title}`}
                  aria-current={i === index || undefined}
                  className="group flex-1 py-2"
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
                </button>
              ))}
            </div>
            <button type="button" className={control} onClick={() => go(index - 1)} aria-label="Previous"><ChevronLeft className="h-4 w-4" /></button>
            {!still && (
              <button type="button" className={control} onClick={() => setPaused((value) => !value)} aria-label={paused ? 'Play slides' : 'Pause slides'}>
                {paused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
              </button>
            )}
            <button type="button" className={control} onClick={() => go(index + 1)} aria-label="Next"><ChevronRight className="h-4 w-4" /></button>
          </div>
        </section>
      </div>
    </aside>
  );
}
