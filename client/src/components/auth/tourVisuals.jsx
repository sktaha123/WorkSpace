// Pictures for the sign-in slides. All names and numbers are made-up examples.

const Bar = ({ value, fill = 'bg-fg-2', marker }) => (
  <div className="relative">
    <div className="h-1.5 rounded-[2px] bg-surface-3">
      <div className={`ws-fill h-full rounded-[2px] ${fill}`} style={{ width: `${value}%` }} />
    </div>
    {marker !== undefined && <span className="absolute -inset-y-1 w-0.5 bg-accent-text" style={{ left: `${marker}%` }} />}
  </div>
);

const Card = ({ title, aside, children }) => (
  <div className="ws-card p-4">
    <div className="flex items-center justify-between gap-3 text-xs">
      <span className="font-medium text-fg">{title}</span>
      <span className="text-fg-3">{aside}</span>
    </div>
    <ul className="ws-stagger mt-2 divide-y divide-line">{children}</ul>
  </div>
);

const Person = ({ initials, tone }) => (
  <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[10px] font-semibold text-white ${tone}`}>{initials}</span>
);

export function Projects() {
  const rows = [
    { name: 'Website launch', done: 72, time: 60, note: 'Ahead', tone: 'ws-badge-green' },
    { name: 'Mobile app', done: 35, time: 55, note: 'Behind', tone: 'ws-badge-amber' },
    { name: 'Office move', done: 48, time: 50, note: 'On pace', tone: 'ws-badge-green' },
  ];
  return (
    <Card title="Projects" aside="Example">
      {rows.map((row) => (
        <li key={row.name} className="py-3">
          <div className="mb-2 flex items-center justify-between gap-3">
            <span className="text-sm text-fg">{row.name}</span>
            <span className={`ws-badge ${row.tone}`}>{row.note}</span>
          </div>
          <Bar value={row.done} marker={row.time} />
        </li>
      ))}
    </Card>
  );
}

export function People() {
  const rows = [
    ['AR', 'Asha Rao', 'Project lead', 'bg-[#2b6f73]'],
    ['RM', 'Ravi Menon', 'Design', 'bg-[#7a5a1e]'],
    ['NK', 'Noor Khan', 'Engineering', 'bg-[#8e3f5c]'],
    ['JD', 'Joel Dias', 'Engineering', 'bg-[#4d5a8a]'],
  ];
  return (
    <Card title="Website launch" aside="4 people">
      {rows.map(([initials, name, role, tone]) => (
        <li key={name} className="flex items-center gap-3 py-2.5">
          <Person initials={initials} tone={tone} />
          <span className="flex-1 text-sm text-fg">{name}</span>
          <span className="text-xs text-fg-3">{role}</span>
        </li>
      ))}
    </Card>
  );
}

export function Tasks() {
  const rows = [
    ['Design the home page', 'Ravi', 'Done', 'ws-badge-green'],
    ['Set up analytics', 'Noor', 'In review', 'ws-badge-amber'],
    ['Write the pricing page', 'Asha', 'Overdue', 'ws-badge-red'],
    ['Draft the launch email', 'Joel', 'To do', ''],
  ];
  return (
    <Card title="Tasks" aside="Website launch">
      {rows.map(([task, who, status, tone]) => (
        <li key={task} className="flex items-center gap-3 py-2.5">
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm text-fg">{task}</span>
            <span className="block text-[11px] text-fg-3">{who}</span>
          </span>
          <span className={`ws-badge ${tone}`}>{status}</span>
        </li>
      ))}
    </Card>
  );
}

export function Review() {
  return (
    <div className="ws-card p-4">
      <p className="text-xs text-fg-3">Waiting for your review (example)</p>
      <p className="mt-1.5 text-[15px] font-semibold text-fg">Set up analytics</p>
      <p className="text-xs text-fg-3">Noor Khan, Website launch</p>
      <p className="mt-3 rounded-lg border border-line bg-surface-2 p-3 text-sm text-fg-2">
        Tracking is live on every page. Screenshot of the first day attached.
      </p>
      <div className="mt-3 flex justify-end gap-2" aria-hidden="true">
        <span className="ws-btn-secondary !px-3 !py-1.5 !text-xs">Send back</span>
        <span className="ws-btn-primary !px-3 !py-1.5 !text-xs">Approve</span>
      </div>
    </div>
  );
}

export function Team() {
  const rows = [
    ['Goals', 'Sign 20 paying teams', '14 of 20'],
    ['Attendance', 'In today', '11 of 12'],
    ['Leave', 'Requests to decide', '1'],
    ['Chat', 'Design team', '3 new'],
  ];
  return (
    <Card title="Around the work" aside="Example">
      {rows.map(([area, what, value]) => (
        <li key={area} className="flex items-center gap-3 py-3">
          <span className="w-20 shrink-0 text-xs text-fg-3">{area}</span>
          <span className="flex-1 text-sm text-fg">{what}</span>
          <span className="text-xs tabular-nums text-fg-2">{value}</span>
        </li>
      ))}
    </Card>
  );
}
