// The screens shown in the sign-in product film: a miniature of the app with made-up data.
// Each scene draws itself for a given step; `data-t` marks what the cursor can point at.
// Only show things the product really does.
import { useEffect, useState } from 'react';
import { Plus, Users } from 'lucide-react';
import useCountUp from '../../hooks/useCountUp';
import { Mark } from '../Brand';

const TONE = { AR: 'bg-[#2b6f73]', RM: 'bg-[#7a5a1e]', NK: 'bg-[#8e3f5c]', JD: 'bg-[#4d5a8a]' };
const NAMES = { AR: 'Asha Rao', RM: 'Ravi Menon', NK: 'Noor Khan', JD: 'Joel Dias' };

const Face = ({ id, size = 'h-6 w-6 text-[9px]' }) => (
  <span className={`flex shrink-0 items-center justify-center rounded-full font-semibold text-white ${size} ${TONE[id]}`}>{id}</span>
);

const Bar = ({ value, fill = 'bg-fg-2', marker }) => (
  <div className="relative">
    <div className="h-1.5 rounded-[2px] bg-surface-3">
      <div className={`h-full rounded-[2px] transition-[width] duration-1000 ease-ws ${fill}`} style={{ width: `${value}%` }} />
    </div>
    {marker !== undefined && <span className="absolute -inset-y-1 w-0.5 bg-accent-text" style={{ left: `${marker}%` }} />}
  </div>
);

const Head = ({ title, action, target }) => (
  <div className="mb-3 flex items-center justify-between">
    <p className="text-[15px] font-semibold text-fg">{title}</p>
    {action && (
      <span data-t={target} className="flex items-center gap-1 rounded-lg bg-accent px-2.5 py-1.5 text-[11px] font-medium text-accent-fg">
        <Plus className="h-3 w-3" /> {action}
      </span>
    )}
  </div>
);

const Row = ({ children, className = '' }) => (
  <div className={`ws-film-in rounded-lg border border-line bg-surface-2 px-3 py-2 ${className}`}>{children}</div>
);

// A box that opens over the screen, as the app's dialogs do.
const Dialog = ({ title, children }) => (
  <div className="absolute inset-0 flex items-center justify-center bg-black/40">
    <div className="ws-film-pop w-[230px] rounded-xl border border-line-strong bg-surface p-3 shadow-pop">
      <p className="mb-2 text-[13px] font-semibold text-fg">{title}</p>
      {children}
    </div>
  </div>
);

function Typed({ text }) {
  const [length, setLength] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setLength((n) => Math.min(n + 1, text.length)), 70);
    return () => clearInterval(id);
  }, [text]);
  return <>{text.slice(0, length)}<span className="ws-film-caret" /></>;
}

/** New project: press the button, type a name, create it, see it in the list. */
export function CreateProject({ step }) {
  const created = step >= 3;
  return (
    <>
      <Head title="Projects" action="New project" target="new" />
      <div className="space-y-2">
        {created && (
          <Row className="!border-accent">
            <p className="flex justify-between text-[12px] text-fg"><span>Website launch</span><span className="ws-badge ws-badge-green">New</span></p>
            <div className="mt-2"><Bar value={0} /></div>
          </Row>
        )}
        {[['Mobile app', 35, 55], ['Office move', 48, 50]].map(([name, done, time]) => (
          <Row key={name}>
            <p className="flex justify-between text-[12px] text-fg"><span>{name}</span><span className="text-fg-3">{done}%</span></p>
            <div className="mt-2"><Bar value={done} marker={time} /></div>
          </Row>
        ))}
      </div>
      {(step === 1 || step === 2) && (
        <Dialog title="New project">
          <div className="rounded-lg border border-line-strong bg-surface-2 px-2.5 py-1.5 text-[12px] text-fg"><Typed text="Website launch" /></div>
          <div className="mt-2 flex justify-end">
            <span data-t="create" className="rounded-lg bg-accent px-3 py-1.5 text-[11px] font-medium text-accent-fg">Create project</span>
          </div>
        </Dialog>
      )}
    </>
  );
}

/** Add people: choose a whole department and watch them join. */
export function AddTeam({ step }) {
  const joined = step >= 2 ? ['AR', 'RM', 'NK', 'JD'] : ['AR'];
  return (
    <>
      <Head title="Website launch" action="Add people" target="add" />
      <p className="mb-2 text-[11px] text-fg-3">People {joined.length}</p>
      <div className="space-y-1.5">
        {joined.map((id, i) => (
          <Row key={id} className="flex items-center gap-2.5 !py-1.5">
            <Face id={id} />
            <span className="flex-1 text-[12px] text-fg">{NAMES[id]}</span>
            <span className="text-[10px] text-fg-3">{i === 0 ? 'Project lead' : 'Added'}</span>
          </Row>
        ))}
      </div>
      {step === 1 && (
        <Dialog title="Add a department">
          {[['dept', 'Engineering', '3 people'], ['x', 'Finance', '2 people']].map(([target, name, count]) => (
            <div key={name} data-t={target} className="mb-1.5 flex items-center gap-2 rounded-lg border border-line bg-surface-2 px-2.5 py-2 text-[12px] text-fg">
              <Users className="h-3.5 w-3.5 text-fg-3" /><span className="flex-1">{name}</span><span className="text-[10px] text-fg-3">{count}</span>
            </div>
          ))}
        </Dialog>
      )}
    </>
  );
}

/** Tasks: a new one is assigned, then its status moves on. */
export function AssignWork({ step }) {
  const tasks = [
    ['Design the home page', 'RM', 'Done', 'ws-badge-green'],
    ['Write the pricing page', 'AR', step >= 2 ? 'In progress' : 'To do', step >= 2 ? 'ws-badge-amber' : ''],
  ];
  return (
    <>
      <Head title="Tasks" action="Add task" target="task" />
      <div className="space-y-1.5">
        {step >= 1 && (
          <Row className="flex items-center gap-2.5 !border-accent">
            <Face id="NK" />
            <span className="min-w-0 flex-1">
              <span className="block text-[12px] text-fg">Set up analytics</span>
              <span className="block text-[10px] text-fg-3">Noor, due Friday</span>
            </span>
            <span className={`ws-badge ${step >= 2 ? 'ws-badge-amber' : ''}`}>{step >= 2 ? 'In progress' : 'To do'}</span>
          </Row>
        )}
        {tasks.map(([name, id, status, tone]) => (
          <Row key={name} className="flex items-center gap-2.5">
            <Face id={id} />
            <span className="flex-1 text-[12px] text-fg">{name}</span>
            <span className={`ws-badge ${tone}`}>{status}</span>
          </Row>
        ))}
      </div>
    </>
  );
}

/** Review: the manager approves and the project's progress moves. */
export function ApproveWork({ step }) {
  const done = step >= 1;
  return (
    <>
      <Head title="Reviews" />
      <Row>
        <div className="flex items-center gap-2.5">
          <Face id="NK" />
          <span className="flex-1">
            <span className="block text-[12px] font-medium text-fg">Set up analytics</span>
            <span className="block text-[10px] text-fg-3">Noor sent proof of work</span>
          </span>
          <span className={`ws-badge ${done ? 'ws-badge-green' : 'ws-badge-amber'}`}>{done ? 'Approved' : 'In review'}</span>
        </div>
        <div className="mt-2.5 flex justify-end gap-2">
          <span className="rounded-lg border border-line-strong px-2.5 py-1 text-[11px] text-fg-2">Send back</span>
          <span data-t="approve" className={`rounded-lg px-3 py-1 text-[11px] font-medium text-accent-fg ${done ? 'bg-ok' : 'bg-accent'}`}>{done ? 'Done' : 'Approve'}</span>
        </div>
      </Row>
      <Row className="mt-3">
        <p className="flex justify-between text-[12px] text-fg">
          <span>Website launch</span><span className="tabular-nums text-fg-2">{done ? 72 : 60}%</span>
        </p>
        <div className="mt-2.5"><Bar value={done ? 72 : 60} fill={done ? 'bg-ok' : 'bg-fg-2'} marker={66} /></div>
        <p className="mt-2 text-[10px] text-fg-3">{done ? 'Now ahead of the deadline' : 'Slightly behind the deadline'}</p>
      </Row>
    </>
  );
}

function Stat({ label, value, tone = 'text-fg' }) {
  return (
    <div className="ws-film-in flex-1 rounded-lg bg-surface-2 px-2.5 py-1">
      <p className="text-[10px] text-fg-3">{label}</p>
      <p className={`text-[15px] font-semibold tabular-nums ${tone}`}>{useCountUp(value)}</p>
    </div>
  );
}

/** Overview, then the closing card. */
export function Overview({ step, onStart }) {
  if (step >= 1) {
    return (
      <div className="ws-film-pop absolute inset-0 flex flex-col items-center justify-center gap-3 bg-surface px-6 text-center">
        <Mark className="w-14 text-fg" />
        <p className="text-balance text-lg font-semibold leading-snug text-fg">Every project, every person, one place.</p>
        <button type="button" onClick={onStart} className="rounded-lg bg-accent px-4 py-2 text-[12px] font-medium text-accent-fg hover:bg-accent-hover">
          Create your account
        </button>
      </div>
    );
  }
  return (
    <>
      <Head title="All projects" />
      <div className="mb-2 flex gap-2">
        <Stat label="Projects" value={3} />
        <Stat label="Tasks done" value={38} />
        <Stat label="Overdue" value={2} tone="text-bad" />
      </div>
      <div className="space-y-1.5">
        {[['Website launch', 72, 66, 'Ahead', 'ws-badge-green'], ['Mobile app', 35, 55, 'Behind', 'ws-badge-amber'], ['Office move', 48, 50, 'On pace', 'ws-badge-green']].map(([name, value, time, note, tone]) => (
          <Row key={name} className="!py-1.5">
            <p className="flex justify-between text-[12px] text-fg"><span>{name}</span><span className={`ws-badge ${tone}`}>{note}</span></p>
            <div className="ws-film-grow mt-1.5"><Bar value={value} marker={time} /></div>
          </Row>
        ))}
      </div>
    </>
  );
}
