import { useEffect, useRef, useState } from 'react';
import { Pause, Play, RotateCcw } from 'lucide-react';
import { Mark } from '../Brand';
import TiltStage from './TiltStage';
import ProductFilm from './ProductFilm';
import { AddTeam, ApproveWork, AssignWork, CreateProject, Overview } from './filmScenes';

// The film's script. A step lasts `ms`; `target` is where the cursor goes and `click` shows a press.
// Every caption describes something the product does today.
const SCENES = [
  {
    id: 'projects', tab: 'Projects', menu: 'Projects', screen: CreateProject, lights: ['--ws-glow-a', '--ws-glow-b'],
    title: 'Start a project in seconds', text: 'Name it, set a deadline and it is ready for your team.',
    steps: [{ ms: 1500, target: 'new', click: true }, { ms: 1400 }, { ms: 1100, target: 'create', click: true }, { ms: 1800 }],
  },
  {
    id: 'team', tab: 'Team', menu: 'Projects', screen: AddTeam, lights: ['--ws-glow-e', '--ws-glow-d'],
    title: 'Bring the right people in', text: 'Add one person or a whole department to a project.',
    steps: [{ ms: 1500, target: 'add', click: true }, { ms: 1500, target: 'dept', click: true }, { ms: 2200 }],
  },
  {
    id: 'tasks', tab: 'Tasks', menu: 'Tasks', screen: AssignWork, lights: ['--ws-glow-b', '--ws-glow-c'],
    title: 'Give every task an owner', text: 'Each person sees their own work and when it is due.',
    steps: [{ ms: 1500, target: 'task', click: true }, { ms: 1400 }, { ms: 2000 }],
  },
  {
    id: 'review', tab: 'Review', menu: 'Reviews', screen: ApproveWork, lights: ['--ws-glow-f', '--ws-glow-e'],
    title: 'Approve finished work', text: 'Check the proof, approve it, and the project moves forward.',
    steps: [{ ms: 1900, target: 'approve', click: true }, { ms: 2600 }],
  },
  {
    id: 'overview', tab: 'Progress', menu: 'Home', screen: Overview, lights: ['--ws-glow-d', '--ws-glow-a'],
    title: 'See where everything stands', text: 'Done work against time passed, for every project.',
    steps: [{ ms: 3200 }, { ms: 3600 }],
  },
];

const lengthOf = (scene) => scene.steps.reduce((sum, step) => sum + step.ms, 0);

/**
 * The half of the sign-in screen that says what Goalstrand is: a headline and a short, self-playing
 * film of the app. It can be paused, stops while off screen, and for people who asked for reduced
 * motion it does not play: each chapter shows its finished screen instead.
 */
export default function ProductTour({ onStart }) {
  const [still] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const [{ scene, step, run }, setAt] = useState({ scene: 0, step: 0, run: 0 });
  const [paused, setPaused] = useState(false);
  const [visible, setVisible] = useState(true);
  const root = useRef(null);
  const playing = !paused && !still && visible;
  const current = SCENES[scene];
  const lastStep = current.steps.length - 1;
  // Reduced motion: the finished screen. The overview's finished screen is the list, not the end card.
  const shown = still ? (current.id === 'overview' ? 0 : lastStep) : Math.min(step, lastStep);

  useEffect(() => {
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting), { threshold: 0.25 });
    observer.observe(root.current);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!playing) return undefined;
    const timer = setTimeout(() => {
      setAt((at) => (at.step < SCENES[at.scene].steps.length - 1
        ? { ...at, step: at.step + 1 }
        : { scene: (at.scene + 1) % SCENES.length, step: 0, run: at.run + 1 }));
    }, current.steps[shown].ms);
    return () => clearTimeout(timer);
  }, [playing, scene, shown, current]);

  const jump = (next) => setAt((at) => ({ scene: next, step: 0, run: at.run + 1 }));
  const control = 'flex h-8 w-8 items-center justify-center rounded-lg border border-line text-fg-3 transition-colors hover:border-line-strong hover:text-fg';

  return (
    <aside ref={root} id="how-it-works" className="ws-auth-aside relative order-2 overflow-hidden border-t border-line bg-surface-2/40 lg:order-1 lg:border-r lg:border-t-0">
      {/* One wash of light per chapter; they cross-fade, so the room changes colour as it plays. */}
      {SCENES.map((entry, i) => (
        <div
          key={entry.id}
          aria-hidden="true"
          className={`ws-tour-light ${i === scene ? 'opacity-100' : 'opacity-0'}`}
          style={{ '--light-a': `var(${entry.lights[0]})`, '--light-b': `var(${entry.lights[1]})` }}
        />
      ))}

      <div className="ws-tour-column relative mx-auto flex h-full w-full max-w-3xl flex-col justify-center px-5 py-10 sm:px-6 lg:px-8 lg:py-6 [@media(max-height:760px)]:py-5">
        {/* On smaller screens the headline sits above the form instead (AuthLayout). */}
        <div className="ws-rise hidden lg:block">
          <p className="flex items-center gap-2 text-fg">
            <Mark className="w-7" />
            <span className="text-sm font-semibold tracking-tight">Goalstrand</span>
          </p>
          <h2 className="mt-5 text-balance text-3xl font-semibold leading-tight tracking-tight text-fg xl:text-4xl [@media(max-height:760px)]:mt-3 [@media(max-height:760px)]:!text-2xl">
            Run your company’s projects in one place.
          </h2>
        </div>

        <section aria-label="A short look at Goalstrand" className="lg:mt-6 lg:[@media(max-height:760px)]:mt-4">
          <div className="ws-rise" style={{ animationDelay: '120ms' }}>
            <TiltStage>
              <ProductFilm
                scene={current}
                step={shown}
                target={still ? undefined : current.steps[shown].target}
                click={playing && Boolean(current.steps[shown].click)}
                onStart={onStart}
              />
            </TiltStage>
          </div>

          <div key={current.id} className="animate-fade-in mt-6 min-h-[64px] [@media(max-height:760px)]:mt-4">
            <h3 className="text-lg font-semibold tracking-tight text-fg">{current.title}</h3>
            <p className="mt-1 text-sm text-fg-2">{current.text}</p>
          </div>

          <div className="ws-rise mt-3 flex items-end gap-2" style={{ animationDelay: '240ms' }}>
            <div className="grid flex-1 grid-cols-5 gap-1.5">
              {SCENES.map((entry, i) => (
                <button
                  key={entry.id}
                  type="button"
                  onClick={() => jump(i)}
                  aria-label={`Show: ${entry.title}`}
                  aria-current={i === scene || undefined}
                  className="group min-w-0 py-1.5 text-left"
                >
                  <span className="block h-[3px] overflow-hidden rounded-full bg-surface-3 group-hover:bg-line-strong">
                    {i < scene && <span className="block h-full bg-fg-3" />}
                    {i === scene && (
                      <span
                        key={run}
                        className={`block h-full bg-accent-text ${still ? '' : 'ws-tour-progress'}`}
                        style={{ animationDuration: `${lengthOf(entry)}ms`, animationPlayState: playing ? 'running' : 'paused' }}
                      />
                    )}
                  </span>
                  <span className={`mt-1.5 block truncate text-[11px] ${i === scene ? 'font-medium text-fg' : 'text-fg-3 group-hover:text-fg-2'}`}>{entry.tab}</span>
                </button>
              ))}
            </div>
            {!still && (
              <>
                <button type="button" className={control} onClick={() => setPaused((value) => !value)} aria-label={paused ? 'Play' : 'Pause'}>
                  {paused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
                </button>
                <button type="button" className={control} onClick={() => { setPaused(false); jump(0); }} aria-label="Play from the start">
                  <RotateCcw className="h-3.5 w-3.5" />
                </button>
              </>
            )}
          </div>
        </section>
      </div>
    </aside>
  );
}
