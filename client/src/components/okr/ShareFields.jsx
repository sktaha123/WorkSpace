import { formatValue } from '../../utils/okr';
import Avatar from '../ui/Avatar';
import { equalParts } from './goalForm';

/** Who adds to a number, and how much of it is theirs. value: { [userId]: '5000' | '' }, only for those who are in. */
export default function ShareFields({ value, onChange, members, total, number }) {
  const ids = members.filter((m) => m.id in value).map((m) => m.id);
  const sum = ids.reduce((all, id) => all + (Number(value[id]) || 0), 0);
  const toggle = (id) => {
    const next = { ...value };
    if (id in next) delete next[id]; else next[id] = '';
    onChange(next);
  };
  const split = () => {
    const parts = equalParts(Number(total), ids.length);
    onChange(Object.fromEntries(ids.map((id, i) => [id, String(parts[i])])));
  };
  const left = Number((Number(total) - sum).toFixed(2));
  return (
    <div>
      <ul className="max-h-72 divide-y divide-line overflow-y-auto rounded-lg border border-line">
        {members.map((m) => (
          <li key={m.id} className="flex min-h-14 items-center gap-3 px-3">
            <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 self-stretch">
              <input type="checkbox" checked={m.id in value} onChange={() => toggle(m.id)} className="h-5 w-5 shrink-0 accent-accent" />
              <Avatar name={m.name} src={m.avatar} size="sm" />
              <span className="min-w-0 truncate text-sm text-fg">{m.name}</span>
            </label>
            {m.id in value && <input type="number" inputMode="decimal" step="any" min="0" aria-label={`Part of ${m.name}`} placeholder="No part" className="ws-input !w-28 shrink-0 text-right" value={value[m.id]} onChange={(e) => onChange({ ...value, [m.id]: e.target.value })} />}
          </li>
        ))}
      </ul>
      {ids.length > 0 && Number(total) > 0 && (
        <div className="mt-2 flex min-h-11 items-center justify-between gap-3">
          <p className="text-xs text-fg-3">{!sum ? 'Everyone chosen can add to it.' : left === 0 ? 'The parts add up.' : left > 0 ? `${formatValue(number, left)} is not given to anyone yet.` : `${formatValue(number, -left)} more than the goal.`}</p>
          <button type="button" className="ws-btn-secondary shrink-0" onClick={split}>Split equally</button>
        </div>
      )}
    </div>
  );
}
