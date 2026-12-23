import { Check, X } from 'lucide-react';

// One goal followed through the app. Everything is sized in em and the stage sets the em (see
// .ws-how-stage in index.css), so the whole scene scales as one piece. The markup is the finished
// state; Story.jsx sets the earlier states, so with reduced motion it still makes sense.
const TASKS = [
  { title: 'Write the pricing page', who: 'Noor Khan', due: 'Dec 28', color: '#3451b2' },
  { title: 'Move the old pages', who: 'Elena Ortiz', due: 'Jan 5', color: '#5b6478' },
  { title: 'Test it on phones', who: 'Tom Becker', due: 'Jan 9', color: '#a33a5c' },
];
const PLANS = [['Starter', '$0'], ['Team', '$12'], ['Company', '$29']];

const Face = ({ name, color, ...props }) => (
  <span {...props} className="grid size-[2em] shrink-0 place-items-center rounded-full font-semibold text-white" style={{ background: color }}>
    <span className="text-[0.75em]">{name.split(' ').map((n) => n[0]).join('')}</span>
  </span>
);

// Three threads per task. They leave the goal together and end as the line above each task.
const three = (draw) => [-4, 0, 4].map(draw);
const WIDE = [
  three((o) => `M${348 + o} 178C${348 + o} 232 312 ${252 + o} 224 ${252 + o}H0`),
  three((o) => `M${360 + o} 178C${360 + o} 222 ${330 + o} ${252 + o} 250 ${252 + o}H470`),
  three((o) => `M${372 + o} 178C${372 + o} 232 408 ${252 - o} 496 ${252 - o}H720`),
];
const TALL = [218, 304, 390].map((y, i) => three((o) => `M${8 + i * 3 + o * 0.6} 172V${y - 26}Q${8 + i * 3 + o * 0.6} ${y + o} ${38 + i * 3} ${y + o}H360`));

const Threads = ({ box, sets, className }) => (
  <svg viewBox={`0 0 ${box}`} fill="none" className={`absolute inset-0 h-full w-full overflow-visible ${className}`}>
    <defs>
      <linearGradient id={`how-${className}`} gradientUnits="userSpaceOnUse" x1="0" y1="170" x2="0" y2={sets === WIDE ? 254 : 400}>
        <stop stopColor="#d2394f" />
        <stop offset="1" stopColor="#e2783c" />
      </linearGradient>
    </defs>
    {sets.map((set, i) => set.map((d) => <path key={d} data-thread={i} d={d} pathLength="1" stroke={`url(#how-${className})`} strokeWidth="1.8" />))}
    <path data-pulse d={sets[0][1]} pathLength="1" stroke="#8e1f2f" strokeWidth="5" strokeLinecap="round" className="invisible" />
  </svg>
);

export default function StoryScene() {
  return (
    <div className="ws-how-stage" role="img" aria-label="Example: the goal Launch the new website is split into three tasks. The pricing page is approved, a check-in takes the goal from 40% to 70%, and it moves from at risk to on track.">
      <div className="ws-how-scene" aria-hidden="true">
        <div data-tasks className="absolute inset-0">
          <Threads box="720 360" sets={WIDE} className="ws-how-wide" />
          <Threads box="360 470" sets={TALL} className="ws-how-tall" />
          {TASKS.map((task, i) => (
            <div key={task.title} data-task={i} className={`ws-how-task ws-how-task-${i}`}>
              <p className="text-[1.5em] font-medium leading-tight">{task.title}</p>
              <div className="mt-[0.9em] flex items-center gap-[0.7em] text-fg-2">
                <Face data-face name={task.who} color={task.color} />
                <span className="text-[1.2em]">{task.who}</span>
                <span className="ml-auto text-[1.2em]">
                  {i === 0 ? (
                    <span className="grid justify-items-end">
                      <span data-due className="invisible [grid-area:1/1]">{task.due}</span>
                      <span data-done className="flex items-center gap-[0.35em] font-medium text-ok [grid-area:1/1]"><Check className="size-[1.2em]" strokeWidth={2.5} />Done</span>
                    </span>
                  ) : task.due}
                </span>
              </div>
            </div>
          ))}
        </div>

        <div data-goal className="absolute inset-x-0 top-0">
          <div className="flex items-end justify-between gap-[2em]">
            <div className="min-w-0">
              <p className="ws-how-goal font-display font-medium leading-[1.05] tracking-[-0.025em]">Launch the new website</p>
              <p className="mt-[0.5em] text-[1.25em] text-fg-3">Company goal</p>
            </div>
            <p className="ws-how-number font-display font-medium leading-[0.85] tracking-[-0.04em]"><span data-count>70</span>%</p>
          </div>
          <div className="relative mt-[1.6em] h-[1.4em] rounded-[3px] bg-[#14161a]/10">
            <div data-bar className="absolute inset-y-0 left-0 w-[70%] overflow-hidden rounded-[3px] bg-warn"><span data-green className="absolute inset-0 bg-ok" /></div>
            <span className="absolute -bottom-[0.7em] -top-[0.7em] left-[57%] w-[2px] bg-accent" />
          </div>
          <div className="relative mt-[1.1em] flex items-center justify-between text-[1.25em]">
            <span className="text-fg-2"><span data-pages className="font-medium text-fg">7</span> of 10 pages live</span>
            <span className="absolute left-[57%] -translate-x-1/2 font-medium text-accent-text">Today</span>
            <span className="grid justify-items-end font-medium">
              <span data-risk className="invisible text-warn [grid-area:1/1]">At risk</span>
              <span data-track className="text-ok [grid-area:1/1]">On track</span>
            </span>
          </div>
        </div>

        <div data-review className="ws-how-review ws-lp-window invisible bg-white">
          <div className="flex min-h-0 flex-1 flex-col p-[2.2em]">
            <p className="font-display text-[2.2em] font-medium leading-tight tracking-[-0.02em]">Write the pricing page</p>
            <div className="mt-[1em] flex items-center gap-[0.7em] text-fg-2"><Face name="Noor Khan" color="#3451b2" /><span className="text-[1.25em]">Noor sent this for review</span></div>
            <p className="ws-how-note mt-[1.4em] text-[1.35em] leading-snug">Three plans, one short line each.</p>
            <div className="mt-auto flex gap-[0.8em] pt-[1.4em] text-[1.25em] font-medium">
              <span className="flex h-[2.9em] items-center gap-[0.4em] rounded-full px-[1.2em] ring-1 ring-inset ring-[#14161a]/20"><X className="size-[1.1em]" />Send back</span>
              <span data-approve className="relative grid h-[2.9em] place-items-center overflow-hidden rounded-full bg-accent px-[1.4em] text-white">
                <span className="[grid-area:1/1]">Approve</span>
                <span data-approved className="absolute inset-0 flex items-center justify-center gap-[0.3em] bg-ok"><Check className="size-[1.1em]" strokeWidth={2.5} />Done</span>
              </span>
            </div>
          </div>
          <div className="ws-how-proof bg-[#f2f1ee] text-[#14161a]">
            <p className="font-display text-[1.9em] font-medium">Simple pricing</p>
            <div className="mt-[1.4em] grid grid-cols-3 gap-[1em]">
              {PLANS.map(([name, price], i) => (
                <div key={name} className={`border-t-2 pt-[0.7em] ${i === 1 ? 'border-accent' : 'border-[#14161a]/25'}`}>
                  <p className="text-[1.05em]">{name}</p>
                  <p className="mt-[0.2em] text-[2.2em] font-semibold leading-none tracking-tight">{price}</p>
                  <span className={`ws-how-plan mt-[1.2em] block h-[1.6em] rounded-full ${i === 1 ? 'bg-accent' : 'bg-[#14161a]/10'}`} />
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
