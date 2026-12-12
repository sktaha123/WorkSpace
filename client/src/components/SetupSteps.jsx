import { Link } from 'react-router-dom';
import { Check } from 'lucide-react';

// The four things that turn an empty account into a working one. Used on the first-run screen and on
// Home until all four are done. `done` values are read from real data by the caller.
const STEPS = [
  { key: 'workspace', title: 'Name your workspace', text: 'Everything your team does lives here.', action: 'Create workspace', to: '/companies/new', row: 'Workspace' },
  { key: 'people', title: 'Invite your team', text: 'Goals and tasks need owners.', action: 'Invite', to: '/members', row: 'People' },
  { key: 'goal', title: 'Set one company goal', text: 'Every other goal supports this one.', action: 'Add goal', to: '/okrs', state: { create: true }, row: 'Company goal' },
  { key: 'task', title: 'Add the first task', text: 'Assign it to someone.', action: 'Add task', to: '/tasks', state: { create: true }, row: 'First task' },
];

export default function SetupSteps({ done = {}, values = {} }) {
  const count = STEPS.filter((step) => done[step.key]).length;
  const current = STEPS.find((step) => !done[step.key])?.key;

  return (
    <div className="grid items-start gap-4 lg:grid-cols-2">
      <ol className="space-y-2.5" aria-label={`Setup, ${count} of ${STEPS.length} done`}>
        {STEPS.map((step, i) => {
          const isDone = Boolean(done[step.key]);
          const isCurrent = step.key === current;
          return (
            <li key={step.key} className={`ws-card flex flex-wrap items-center gap-3.5 p-4 ${isCurrent ? '!border-slate-900' : ''} ${!isDone && !isCurrent ? 'opacity-55' : ''}`}>
              <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full border text-xs font-semibold ${isDone ? 'border-slate-900 bg-slate-900 text-white' : 'border-slate-300 text-slate-700'}`}>
                {isDone ? <Check className="h-4 w-4" aria-label="Done" /> : i + 1}
              </span>
              <span className="min-w-[180px] flex-1">
                <span className="block text-sm font-semibold text-slate-900">{step.title}</span>
                <span className="block text-xs text-slate-500">{step.text}</span>
              </span>
              {isCurrent && (
                <Link to={step.to} state={step.state} className="ws-btn-primary ml-auto shrink-0 !px-3 !py-1.5 !text-xs">
                  {step.action}
                </Link>
              )}
            </li>
          );
        })}
      </ol>

      <dl className="ws-card divide-y divide-slate-200 px-5 py-1">
        {STEPS.map((step) => (
          <div key={step.key} className="flex min-h-[60px] items-center justify-between gap-4">
            <dt className="text-xs text-slate-500">{step.row}</dt>
            <dd className={`truncate text-sm ${done[step.key] ? 'font-medium text-slate-900' : 'text-xs text-slate-400'}`}>
              {done[step.key] ? values[step.key] || 'Done' : 'Not added yet'}
            </dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
