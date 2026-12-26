import { useMemo, useState } from 'react';
import Avatar from '../ui/Avatar';

const COLUMNS = [
  { key: 'assignedTasks', label: 'Assigned', suffix: '' },
  { key: 'completed', label: 'Completed', suffix: '' },
  { key: 'firstPassRate', label: 'First time', suffix: '%' },
  { key: 'rejectionRate', label: 'Sent back', suffix: '%' },
  { key: 'onTimeRate', label: 'On time', suffix: '%' },
];

/** Every figure of the team side by side, sorted by the column that is pressed. */
export default function TeamTable({ rows }) {
  const [sort, setSort] = useState({ key: 'completed', desc: true });
  const sorted = useMemo(
    () => [...rows].sort((a, b) => (sort.desc ? b[sort.key] - a[sort.key] : a[sort.key] - b[sort.key])),
    [rows, sort],
  );
  return (
    <div className="overflow-x-auto" data-lenis-prevent>
      <table className="w-full min-w-[620px] text-left text-sm">
        <thead>
          <tr className="border-b border-line text-xs text-fg-3">
            <th className="px-5 py-2.5 font-medium">Member</th>
            {COLUMNS.map((column) => (
              <th key={column.key} className="px-4 py-2.5 text-right font-medium" aria-sort={sort.key === column.key ? (sort.desc ? 'descending' : 'ascending') : 'none'}>
                <button
                  type="button"
                  className={`hover:text-fg ${sort.key === column.key ? 'text-fg' : ''}`}
                  onClick={() => setSort((prev) => ({ key: column.key, desc: prev.key === column.key ? !prev.desc : true }))}
                >
                  {column.label} {sort.key === column.key ? (sort.desc ? '↓' : '↑') : ''}
                </button>
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {sorted.map((member) => (
            <tr key={member.id} className="transition-colors hover:bg-surface-2">
              <td className="px-5 py-3">
                <span className="flex items-center gap-2.5">
                  <Avatar name={member.name} src={member.avatar_url} size="sm" />
                  <span className="min-w-0">
                    <span className="block truncate text-fg">{member.name}</span>
                    <span className="block text-2xs text-fg-3">{String(member.role).toLowerCase()}</span>
                  </span>
                </span>
              </td>
              {COLUMNS.map((column) => (
                <td key={column.key} className="px-4 py-3 text-right tabular-nums text-fg-2">{member[column.key] === null ? '–' : `${member[column.key]}${column.suffix}`}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
