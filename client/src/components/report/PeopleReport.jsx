import Avatar from '../ui/Avatar';
import PartBar from '../ui/PartBar';
import Segmented from '../ui/Segmented';
import EmptyState from '../EmptyState';
import useChoice from '../../hooks/useChoice';
import { useIsPhone } from '../../hooks/useIsPhone';
import Headline from './Headline';
import TeamTable from './TeamTable';

const DONE = 'var(--ws-ok)';
const LATE = 'var(--ws-bad)';
const OPEN = 'var(--ws-fg-3)';
const tasks = (n) => `${n} ${n === 1 ? 'task' : 'tasks'}`;
const openOf = (m) => m.assignedTasks - m.completed;
const checked = (m) => m.checked !== 0;

// What to compare the team by: which rows come first, the figure on the right, the bar and the line under it.
const VIEWS = {
  open: {
    label: 'Open work',
    order: (a, b) => (b.overdue || 0) - (a.overdue || 0) || openOf(b) - openOf(a),
    size: openOf,
    parts: (m) => [{ key: 'late', value: m.overdue || 0, color: LATE }, { key: 'open', value: openOf(m) - (m.overdue || 0), color: OPEN }],
    figure: (m) => openOf(m),
    note: (m) => (m.overdue ? <span className="text-bad">{m.overdue} late</span> : openOf(m) ? 'Nothing late' : 'No open tasks'),
  },
  done: {
    label: 'Finished',
    order: (a, b) => b.completed - a.completed,
    size: (m) => m.completed,
    parts: (m) => [{ key: 'done', value: m.completed, color: DONE }],
    figure: (m) => m.completed,
    note: (m) => `of ${tasks(m.assignedTasks)} given`,
  },
  quality: {
    label: 'Right first time',
    order: (a, b) => checked(b) - checked(a) || b.firstPassRate - a.firstPassRate,
    size: () => 100,
    parts: (m) => [{ key: 'first', value: checked(m) ? m.firstPassRate : 0, color: DONE }],
    figure: (m) => (checked(m) ? `${m.firstPassRate}%` : '–'),
    note: (m) => (!checked(m) ? 'No finished work checked yet' : [m.rejectionRate ? `${m.rejectionRate}% sent back` : 'Nothing sent back', m.onTimeRate === null ? null : `${m.onTimeRate}% on time`].filter(Boolean).join(', ')),
  },
};

/** The team by the work they hold, what they finished and how often it was right the first time. A computer adds the full table. */
export default function PeopleReport({ rows }) {
  const isPhone = useIsPhone();
  const options = [...Object.entries(VIEWS).map(([value, v]) => ({ value, label: v.label })), ...(isPhone ? [] : [{ value: 'table', label: 'Table' }])];
  const [kind, choose] = useChoice('ws_people_chart', options.map((o) => o.value));
  if (rows.length === 0) return <EmptyState scene="rest" title="No one has a task yet" />;

  const view = VIEWS[kind];
  const late = rows.filter((m) => m.overdue > 0).length;
  const known = rows.every((m) => m.overdue !== undefined); // an answer kept from before may not say
  const overdue = rows.reduce((n, m) => n + (m.overdue || 0), 0);
  const open = rows.reduce((n, m) => n + openOf(m), 0);
  const longest = view && Math.max(1, ...rows.map(view.size));

  return (
    <div className="space-y-3 lg:space-y-4">
      <Headline keys={[{ label: 'late', value: overdue, color: LATE }, { label: 'open', value: open - overdue, color: OPEN }, { label: 'done', value: rows.reduce((n, m) => n + m.completed, 0), color: DONE }]}>
        {!known ? `${tasks(open)} open` : late > 0 ? `${late} ${late === 1 ? 'person has' : 'people have'} late work` : 'Nobody has late work'}
      </Headline>
      <Segmented label="Compare" options={options} value={kind} onChange={choose} className="max-sm:flex max-sm:[&>button]:flex-1 max-sm:[&>button]:px-1.5" />

      {!view ? <div className="ws-section"><TeamTable rows={rows} /></div> : (
        <ul key={kind} className="ws-section ws-stagger divide-y divide-line">
          {[...rows].sort(view.order).map((m) => (
            <li key={m.id} className="flex items-center gap-3 px-4 py-3.5 sm:px-5">
              <Avatar name={m.name} src={m.avatar_url} size="md" />
              <span className="min-w-0 flex-1">
                <span className="flex items-baseline justify-between gap-3">
                  <span className="truncate text-sm font-medium text-fg">{m.name}</span>
                  <span className="shrink-0 text-sm font-semibold tabular-nums text-fg">{view.figure(m)}</span>
                </span>
                <span className="mt-2 block"><PartBar parts={view.parts(m)} max={longest} label={`${m.name}, ${view.label.toLowerCase()}: ${view.figure(m)}`} /></span>
                <span className="mt-1.5 block text-xs text-fg-3">{view.note(m)}</span>
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
