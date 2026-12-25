import { useState } from 'react';
import Avatar from '../ui/Avatar';

/**
 * Tick people one by one, or add a whole department at once.
 * `selected` is a list of user ids; `onChange` receives the new list.
 */
export default function MemberPicker({ people, departments, failed, selected, onChange, empty = 'Everyone in the company is already on this project.' }) {
  const [search, setSearch] = useState('');

  if (people === null) return <p className="text-xs text-fg-3">Loading people…</p>;
  if (failed) return <p className="text-xs text-bad" role="alert">People did not load. Close this and try again.</p>;
  if (people.length === 0) return <p className="text-xs text-fg-3">{empty}</p>;

  const offered = new Set(people.map((p) => p.id));
  const teams = departments
    .map((d) => ({ id: d.id, name: d.name, ids: (d.members || []).map((m) => m.user_id).filter((id) => offered.has(id)) }))
    .filter((d) => d.ids.length > 0);
  const term = search.trim().toLowerCase();
  const shown = people.filter((p) => p.name.toLowerCase().includes(term));

  const toggle = (id) => onChange(selected.includes(id) ? selected.filter((x) => x !== id) : [...selected, id]);
  const addTeam = (teamId) => {
    const team = teams.find((d) => d.id === teamId);
    if (team) onChange([...new Set([...selected, ...team.ids])]);
  };

  return (
    <div className="space-y-2">
      <div className="flex gap-2">
        <input type="search" className="ws-input min-w-0 flex-1" placeholder="Search people" aria-label="Search people" value={search} onChange={(e) => setSearch(e.target.value)} />
        {teams.length > 0 && (
          <select className="ws-input !w-auto max-w-[190px]" aria-label="Add a whole department" value="" onChange={(e) => addTeam(e.target.value)}>
            <option value="">Add a department</option>
            {teams.map((d) => <option key={d.id} value={d.id}>{d.name} ({d.ids.length})</option>)}
          </select>
        )}
      </div>
      <ul className="max-h-64 divide-y divide-line overflow-y-auto rounded-lg border border-line" data-lenis-prevent>
        {shown.map((person) => (
          <li key={person.id}>
            <label className="flex cursor-pointer items-center gap-2.5 px-3 py-2 hover:bg-surface-2">
              <input type="checkbox" className="h-4 w-4 shrink-0 accent-accent" checked={selected.includes(person.id)} onChange={() => toggle(person.id)} />
              <Avatar name={person.name} src={person.avatar} size="sm" />
              <span className="min-w-0 flex-1 truncate text-sm text-fg">{person.name}</span>
              <span className="text-2xs text-fg-3">{String(person.role || '').toLowerCase()}</span>
            </label>
          </li>
        ))}
        {shown.length === 0 && <li className="px-3 py-3 text-xs text-fg-3">No one matches that name.</li>}
      </ul>
      <p className="text-2xs text-fg-3" aria-live="polite">{selected.length} selected</p>
    </div>
  );
}
