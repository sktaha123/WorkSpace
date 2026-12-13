// Pictures for the sign-in slides. All names and numbers are made-up examples.
// Each is a main card with a stacked plate behind it and small cards floating in front,
// placed at different depths so they separate as the stage tilts.
import { useState } from 'react';
import { Bell, Check, Image as ImageIcon, MessageCircle, Plus, TriangleAlert, Users } from 'lucide-react';
import useCountUp from '../../hooks/useCountUp';

const Bar = ({ value, fill = 'bg-fg-2', marker }) => (
  <div className="relative">
    <div className="h-1.5 rounded-[2px] bg-surface-3">
      <div className={`ws-fill h-full rounded-[2px] transition-[width] duration-700 ease-ws ${fill}`} style={{ width: `${value}%` }} />
    </div>
    {marker !== undefined && <span className="absolute -inset-y-1 w-0.5 bg-accent-text" style={{ left: `${marker}%` }} />}
  </div>
);

const Card = ({ title, aside, children }) => (
  <div className="ws-tilt-card">
    <span className="ws-tilt-plate" aria-hidden="true" />
    <div className="ws-tilt-face">
      <div className="flex items-center justify-between gap-3 border-b border-line pb-2.5 text-xs">
        <span className="font-semibold text-fg">{title}</span>
        <span className="text-fg-3">{aside}</span>
      </div>
      {children}
    </div>
  </div>
);

// A small card in front of the main one. `at` is its corner, `depth` how far forward it sits.
const Float = ({ at, depth = 60, children }) => (
  <div className={`ws-tilt-float ${at}`} style={{ '--depth': `${depth}px` }}>{children}</div>
);

const Person = ({ initials, tone, size = 'h-7 w-7 text-[10px]' }) => (
  <span className={`flex shrink-0 items-center justify-center rounded-full font-semibold text-white ${size} ${tone}`}>{initials}</span>
);

const TONE = { AR: 'bg-[#2b6f73]', RM: 'bg-[#7a5a1e]', NK: 'bg-[#8e3f5c]', JD: 'bg-[#4d5a8a]' };

const Faces = ({ who }) => (
  <span className="flex gap-0.5">
    {who.map((id) => <Person key={id} initials={id} tone={TONE[id]} size="h-5 w-5 text-[8px]" />)}
  </span>
);

const Count = ({ to }) => useCountUp(to);

// A number counts up as its slide arrives; "37 of 70" counts the first part.
const Value = ({ children }) => {
  const [first, ...rest] = String(children).split(' ');
  return <><Count to={Number(first)} />{rest.length > 0 && ` ${rest.join(' ')}`}</>;
};

const Stats = ({ items }) => (
  <dl className="ws-tilt-stats grid grid-cols-3 gap-2 py-3">
    {items.map(([label, value, tone = 'text-fg']) => (
      <div key={label} className="rounded-lg bg-surface-2 px-2.5 py-1.5">
        <dt className="text-[10px] text-fg-3">{label}</dt>
        <dd className={`text-base font-semibold tabular-nums ${tone}`}><Value>{value}</Value></dd>
      </div>
    ))}
  </dl>
);

export function Projects() {
  const rows = [
    { name: 'Website launch', done: 72, time: 60, note: 'Ahead', tone: 'ws-badge-green', meta: '18 of 25 tasks · due 20 Jan', who: ['AR', 'RM', 'NK'] },
    { name: 'Mobile app', done: 35, time: 55, note: 'Behind', tone: 'ws-badge-amber', meta: '7 of 20 tasks · due 28 Feb', who: ['JD', 'NK'] },
    { name: 'Office move', done: 48, time: 50, note: 'On pace', tone: 'ws-badge-green', meta: '12 of 25 tasks · due 15 Mar', who: ['AR', 'JD'] },
  ];
  return (
    <>
      <Card title="All projects" aside="Example company">
        <Stats items={[['Projects', 3], ['Tasks done', '37 of 70'], ['Overdue', 2, 'text-bad']]} />
        <ul className="divide-y divide-line">
          {rows.map((row) => (
            <li key={row.name} className="ws-tilt-row py-2.5">
              <div className="flex items-center justify-between gap-3">
                <span className="text-[13px] font-medium text-fg">{row.name}</span>
                <span className={`ws-badge ${row.tone}`}>{row.note}</span>
              </div>
              <div className="my-2"><Bar value={row.done} marker={row.time} /></div>
              <div className="flex items-center justify-between gap-3">
                <span className="text-[11px] text-fg-3 tabular-nums">{row.meta}</span>
                <Faces who={row.who} />
              </div>
            </li>
          ))}
        </ul>
      </Card>
      <Float at="right-0 -top-4 sm:-right-3" depth={70}>
        <TriangleAlert className="h-3.5 w-3.5 text-warn" /> Mobile app needs attention
      </Float>
    </>
  );
}

export function People() {
  const rows = [
    ['AR', 'Asha Rao', 'Project lead', '4 open'],
    ['RM', 'Ravi Menon', 'Design', '3 open'],
    ['NK', 'Noor Khan', 'Engineering', '5 open'],
    ['JD', 'Joel Dias', 'Engineering', '2 open'],
  ];
  return (
    <>
      <Card title="Website launch" aside="4 people">
        <Stats items={[['People', 4], ['Departments', 2], ['Open tasks', 14]]} />
        <ul className="divide-y divide-line">
          {rows.map(([id, name, role, open]) => (
            <li key={id} className="ws-tilt-row flex items-center gap-3 py-2.5">
              <Person initials={id} tone={TONE[id]} />
              <span className="min-w-0 flex-1">
                <span className="block text-[13px] text-fg">{name}</span>
                <span className="block text-[11px] text-fg-3">{role}</span>
              </span>
              <span className="text-[11px] text-fg-3 tabular-nums">{open}</span>
            </li>
          ))}
        </ul>
      </Card>
      <Float at="right-0 -top-4 sm:-right-3" depth={65}>
        <Plus className="h-3.5 w-3.5 text-accent-text" /> Add people
      </Float>
      <Float at="-bottom-4 left-0 sm:-left-3" depth={85}>
        <Users className="h-3.5 w-3.5 text-ok" /> Engineering added, 2 people
      </Float>
    </>
  );
}

export function Tasks() {
  const rows = [
    ['Write the pricing page', 'AR', 'Due 2 days ago', 'Overdue', 'ws-badge-red'],
    ['Set up analytics', 'NK', 'Due today', 'In review', 'ws-badge-amber'],
    ['Design the home page', 'RM', 'Finished Monday', 'Done', 'ws-badge-green'],
    ['Draft the launch email', 'JD', 'Due 18 Dec', 'To do', ''],
  ];
  return (
    <>
      <Card title="Tasks" aside="Website launch">
        <Stats items={[['To do', 9], ['In review', 3, 'text-warn'], ['Done', 18, 'text-ok']]} />
        <ul className="divide-y divide-line">
          {rows.map(([task, id, due, status, tone]) => (
            <li key={task} className="ws-tilt-row flex items-center gap-3 py-2.5">
              <Person initials={id} tone={TONE[id]} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[13px] text-fg">{task}</span>
                <span className="block text-[11px] text-fg-3">{due}</span>
              </span>
              <span className={`ws-badge ${tone}`}>{status}</span>
            </li>
          ))}
        </ul>
      </Card>
      <Float at="right-0 -top-4 sm:-right-3" depth={75}>
        <Bell className="h-3.5 w-3.5 text-accent-text" /> New task for Joel
      </Float>
    </>
  );
}

export function Review() {
  const [approved, setApproved] = useState(false);
  const done = approved ? 19 : 18;
  return (
    <>
      <Card title="Waiting for your review" aside="Example">
        <div className="flex items-center gap-3 py-3">
          <Person initials="NK" tone={TONE.NK} />
          <span className="min-w-0 flex-1">
            <span className="block text-[13px] font-semibold text-fg">Set up analytics</span>
            <span className="block text-[11px] text-fg-3">Noor Khan, Website launch</span>
          </span>
          <span className={`ws-badge ${approved ? 'ws-badge-green' : 'ws-badge-amber'}`}>{approved ? 'Done' : 'In review'}</span>
        </div>
        <p className="rounded-lg border border-line bg-surface-2 p-3 text-[13px] text-fg-2">Tracking is live on every page.</p>
        <p className="ws-tilt-row mt-2 flex items-center gap-2 rounded-lg border border-line p-2.5 text-xs text-fg-2">
          <ImageIcon className="h-4 w-4 text-fg-3" /> Proof picture: first day of data
        </p>
        <div className="mt-3">
          <p className="mb-2 flex justify-between text-[11px] text-fg-3">
            <span>Website launch</span><span className="tabular-nums">{done} of 25 tasks done</span>
          </p>
          <Bar value={done * 4} fill={approved ? 'bg-ok' : 'bg-fg-2'} marker={60} />
        </div>
        <div className="mt-3 flex justify-end gap-2">
          <button type="button" className="ws-btn-secondary !px-3 !py-1.5 !text-xs" disabled={!approved} onClick={() => setApproved(false)}>Undo</button>
          <button type="button" className="ws-btn-primary !px-3 !py-1.5 !text-xs" disabled={approved} onClick={() => setApproved(true)}>
            {approved ? 'Approved' : 'Approve'}
          </button>
        </div>
      </Card>
      <Float at="right-0 -top-4 sm:-right-3" depth={70}>
        <Check className="h-3.5 w-3.5 text-ok" /> {approved ? 'Progress updated' : 'Try the Approve button'}
      </Float>
    </>
  );
}

export function Team() {
  return (
    <>
      <Card title="Around the work" aside="Example">
        <div className="ws-tilt-row py-3">
          <p className="flex justify-between text-[13px] text-fg"><span>Goal: sign 20 paying teams</span><span className="text-xs text-fg-3 tabular-nums">14 of 20</span></p>
          <div className="mt-2"><Bar value={70} fill="bg-ok" marker={60} /></div>
        </div>
        <div className="ws-tilt-row flex items-center justify-between border-t border-line py-3">
          <span className="text-[13px] text-fg">In today</span>
          <span className="flex items-center gap-2"><Faces who={['AR', 'RM', 'NK', 'JD']} /><span className="text-xs text-fg-3">11 of 12</span></span>
        </div>
        <div className="ws-tilt-row flex items-center justify-between border-t border-line py-3">
          <span className="text-[13px] text-fg">Leave, Ravi, 2 days</span>
          <span className="ws-badge ws-badge-amber">To decide</span>
        </div>
        <div className="space-y-2 border-t border-line pt-3">
          <p className="w-fit max-w-[85%] rounded-lg bg-surface-2 px-3 py-1.5 text-xs text-fg-2">The new home page is ready to look at.</p>
          <p className="ml-auto w-fit max-w-[85%] rounded-lg bg-accent px-3 py-1.5 text-xs text-accent-fg">Looks good. Sending it for review.</p>
        </div>
      </Card>
      <Float at="right-0 -top-4 sm:-right-3" depth={70}>
        <MessageCircle className="h-3.5 w-3.5 text-accent-text" /> Asha is typing
      </Float>
    </>
  );
}
