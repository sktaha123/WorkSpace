import { Link } from 'react-router-dom';
import { Check } from 'lucide-react';
import useFeatures from '../hooks/useFeatures';
import HowItGoes from './HowItGoes';
import { useTour } from '../context/TourContext';

// The things that turn an empty account into a working one. On Home until
// all are done; the first one is done on the screen before it (pages/CreateCompany.jsx). A company without goals has no goal step. `done` values are read from real data by the caller.
const ALL = [
  { key: 'workspace', title: 'Name your company', text: 'Everything your team does lives here.', action: 'Create company', to: '/companies/new' },
  { key: 'people', title: 'Invite your team', text: 'Send one link on WhatsApp. You accept each person.', action: 'Invite', to: '/members', state: { invite: true } },
  { key: 'task', title: 'Give out the first task', text: 'One person, one date. Ask for a photo when it is done.', action: 'Add task', to: '/tasks', state: { create: true } },
  { key: 'goal', title: 'Set one company goal', text: 'A number everyone works towards.', action: 'Add goal', to: '/okrs', state: { create: true }, feature: 'GOALS' },
];

const LINK = 'inline-flex min-h-11 items-center text-sm font-medium text-fg-2 underline underline-offset-4 hover:text-fg';

export default function SetupSteps({ done = {}, values = {} }) {
  const has = useFeatures();
  const { start } = useTour();
  const STEPS = ALL.filter((step) => has(step.feature) && (done.workspace || !step.feature)); // what a new company has is not known yet
  const count = STEPS.filter((step) => done[step.key]).length;
  const current = STEPS.find((step) => !done[step.key])?.key;

  return (
    <div className="grid items-start gap-y-10 lg:grid-cols-[1.2fr_1fr] lg:gap-x-16">
      <ol className="divide-y divide-line border-y border-line" aria-label={`Setup, ${count} of ${STEPS.length} done`}>
        {STEPS.map((step, i) => {
          const isDone = Boolean(done[step.key]);
          const isCurrent = step.key === current;
          return (
            <li key={step.key} className="flex gap-4 py-4">
              <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full border text-xs font-semibold ${isDone ? 'border-ok text-ok' : isCurrent ? 'border-fg text-fg' : 'border-line-strong text-fg-3'}`}>
                {isDone ? <Check className="h-4 w-4" aria-label="Done" strokeWidth={2.5} /> : i + 1}
              </span>
              <span className="min-w-0 flex-1 pt-1">
                <span className={`block text-base ${isCurrent ? 'font-semibold text-fg' : 'text-fg-2'}`}>{step.title}</span>
                {isDone ? <span className="block truncate text-sm text-fg-3">{values[step.key] || 'Done'}</span> : <span className="block text-sm text-fg-3">{step.text}</span>}
                {isCurrent && <Link to={step.to} state={step.state} className="ws-btn-primary mt-3 max-lg:min-h-12 max-lg:w-full">{step.action}</Link>}
                {/* The order is advice: someone who works alone starts with a task. */}
                {!isDone && !isCurrent && done.workspace && <Link to={step.to} state={step.state} className="inline-flex min-h-11 items-center text-sm font-medium text-fg-2 underline underline-offset-4 hover:text-fg">{step.action}</Link>}
              </span>
            </li>
          );
        })}
      </ol>
      <div>
        <HowItGoes />
        <div className="mt-3 flex flex-wrap gap-x-6">
          <button type="button" onClick={start} className={LINK}>Show me around</button>
          {done.workspace && <Link to="/guide" className={LINK}>See everything you can do</Link>}
        </div>
      </div>
    </div>
  );
}
