import { Link } from 'react-router-dom';
import Ring from '../ui/Ring';
import PartBar from '../ui/PartBar';
import Segmented from '../ui/Segmented';
import EmptyState from '../EmptyState';
import useChoice from '../../hooks/useChoice';
import Headline from './Headline';

const KINDS = [{ value: 'bars', label: 'Bars' }, { value: 'rings', label: 'Rings' }];
const DONE = 'var(--ws-ok)';
const LATE = 'var(--ws-bad)';
const OPEN = 'var(--ws-line-strong)';

const sum = (rows, key) => rows.reduce((n, row) => n + row[key], 0);

/** Departments or projects by how their tasks stand, the ones with late work first. `one`/`many`: what to call them. */
export default function WorkReport({ rows, one, many, linkTo }) {
  const [kind, choose] = useChoice('ws_work_chart', KINDS.map((k) => k.value));
  if (rows.length === 0) return <EmptyState title={`No ${one} has tasks yet`} />;

  const sorted = [...rows].sort((a, b) => b.overdue / b.total - a.overdue / a.total || a.completionRate - b.completionRate);
  const late = rows.filter((row) => row.overdue > 0).length;
  const total = sum(rows, 'total');
  const done = sum(rows, 'completed');
  const overdue = sum(rows, 'overdue');
  const partsOf = (row) => [
    { key: 'done', value: row.completed, color: DONE },
    { key: 'late', value: row.overdue, color: LATE },
    { key: 'open', value: row.total - row.completed - row.overdue, color: OPEN },
  ];
  const lateNote = (row) => (row.overdue > 0 ? <span className="text-bad">{row.overdue} late</span> : row.completed === row.total ? 'All done' : `${row.total - row.completed} open`);

  return (
    <div className="space-y-3 lg:space-y-4">
      <Headline
        note={`${done.toLocaleString()} of ${total.toLocaleString()} tasks done`}
        keys={[{ label: 'done', value: done, color: DONE }, { label: 'late', value: overdue, color: LATE }, { label: 'open', value: total - done - overdue, color: OPEN }]}
      >
        {late === 0 ? 'No late work' : `${late} ${late === 1 ? `${one} has` : `${many} have`} late work`}
      </Headline>
      <Segmented label="Chart" options={KINDS} value={kind} onChange={choose} />

      {kind === 'rings' ? (
        <ul className="ws-section ws-stagger grid grid-cols-2 gap-x-4 gap-y-7 p-5 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6">
          {sorted.map((row) => (
            <li key={row.id}>
              <Link to={linkTo(row)} className="flex flex-col items-center text-center transition-opacity hover:opacity-75">
                <Ring parts={partsOf(row)} width={8} className="h-28 w-28" label={`${row.completed} of ${row.total} done, ${row.overdue} late`}>
                  <span className="text-2xl font-semibold leading-none tracking-tight text-fg">{row.completionRate}%</span>
                </Ring>
                <span className="mt-3 line-clamp-2 text-sm font-medium text-fg">{row.name}</span>
                <span className="mt-0.5 text-xs text-fg-3">{lateNote(row)}</span>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <ul className="ws-section ws-stagger divide-y divide-line">
          {sorted.map((row) => (
            <li key={row.id}>
              <Link to={linkTo(row)} className="block px-4 py-3.5 transition-opacity hover:opacity-75">
                <span className="flex items-baseline justify-between gap-3">
                  <span className="truncate text-sm font-medium text-fg">{row.name}</span>
                  <span className="shrink-0 text-sm font-semibold tabular-nums text-fg">{row.completionRate}%</span>
                </span>
                <span className="mt-2.5 block"><PartBar parts={partsOf(row)} max={row.total} label={`${row.completed} of ${row.total} done, ${row.overdue} late`} /></span>
                <span className="mt-2 flex justify-between gap-3 text-xs text-fg-3"><span>{row.completed} of {row.total} done</span><span>{lateNote(row)}</span></span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
