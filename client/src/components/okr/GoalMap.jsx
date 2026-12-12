import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import HealthBadge from './HealthBadge';
import ProgressBar from './ProgressBar';
import { LEVELS, LEVEL_LABELS, formatPct, initials } from '../../utils/okr';

// One ring per level: company goals closest to the centre, then department, then individual.
// With a single company goal, that goal is the centre and the other rings move in.
const RING = { COMPANY: 130, DEPARTMENT: 235, INDIVIDUAL: 330 };
const HUB_RING = { COMPANY: 95, DEPARTMENT: 150, INDIVIDUAL: 285 };
const NODE = { COMPANY: 32, DEPARTMENT: 27, INDIVIDUAL: 23 };
const HUB_NODE = 46;
const ROOM_PER_LEAF = 96; // arc length each outermost goal needs so labels do not collide
const RING_STROKE = { ON_TRACK: 'stroke-emerald-500', AT_RISK: 'stroke-amber-500', OFF_TRACK: 'stroke-red-500' };

const short = (text, max = 16) => (text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text);
const pct = (objective) => Math.max(0, Math.min(100, Number(objective.progress?.progress_pct) || 0));

/**
 * Places the goals on rings. The angle follows the parent links, so a goal sits next to the goals that
 * support it. A goal whose parent is not in this list links to the centre.
 */
function layout(objectives) {
  const byId = new Map(objectives.map((o) => [o.id, o]));
  const parentOf = new Map();
  objectives.forEach((o) => parentOf.set(o.id, o.parent_id && byId.has(o.parent_id) ? o.parent_id : null));

  const children = new Map([[null, []]]);
  objectives.forEach((o) => {
    const parent = parentOf.get(o.id);
    if (!children.has(parent)) children.set(parent, []);
    children.get(parent).push(o);
  });
  children.get(null).sort((a, b) => LEVELS.indexOf(a.level) - LEVELS.indexOf(b.level));

  const roots = children.get(null);
  const hub = roots.length === 1 && roots[0].level === 'COMPANY' ? roots[0] : null;
  const ringOf = (level) => (hub ? HUB_RING : RING)[level] || (hub ? HUB_RING : RING).INDIVIDUAL;
  const first = hub ? children.get(hub.id) || [] : roots;
  const others = objectives.filter((o) => o !== hub);

  const leaves = (o) => (children.get(o.id) || []).reduce((sum, child) => sum + leaves(child), 0) || 1;
  const total = first.reduce((sum, o) => sum + leaves(o), 0) || 1;
  const outer = Math.max(...others.map((o) => ringOf(o.level)), hub ? HUB_RING.DEPARTMENT : RING.COMPANY);
  const scale = Math.max(1, (total * ROOM_PER_LEAF) / (2 * Math.PI * outer));

  const angles = new Map();
  const place = (list, start, span) => {
    const sum = list.reduce((acc, o) => acc + leaves(o), 0);
    let from = start;
    list.forEach((o) => {
      const share = (leaves(o) / sum) * span;
      angles.set(o.id, from + share / 2);
      place(children.get(o.id) || [], from, share);
      from += share;
    });
  };
  place(first, -Math.PI / 2, 2 * Math.PI);

  const size = 2 * (outer * scale + 70);
  const centre = size / 2;
  const nodes = objectives.map((o) => {
    if (o === hub) return { objective: o, x: centre, y: centre };
    const radius = ringOf(o.level) * scale;
    const angle = angles.get(o.id) ?? 0; // a parent loop would leave a goal unplaced
    return { objective: o, x: centre + Math.cos(angle) * radius, y: centre + Math.sin(angle) * radius };
  });
  const rings = LEVELS.filter((l) => others.some((o) => o.level === l)).map((l) => ringOf(l) * scale);

  return { nodes, rings, size, centre, parentOf, children, hubId: hub?.id || null };
}

/** A goal, everything it supports and everything that supports it. */
function family(id, parentOf, children) {
  const ids = new Set([id]);
  for (let up = parentOf.get(id); up && !ids.has(up); up = parentOf.get(up)) ids.add(up);
  const queue = [id];
  while (queue.length) {
    (children.get(queue.shift()) || []).forEach((child) => {
      if (!ids.has(child.id)) { ids.add(child.id); queue.push(child.id); }
    });
  }
  return ids;
}

export default function GoalMap({ objectives, companyName }) {
  const [hovered, setHovered] = useState(null);
  const [selected, setSelected] = useState(null);
  const [drawn, setDrawn] = useState(false);
  const map = useMemo(() => layout(objectives), [objectives]);
  const byId = useMemo(() => new Map(objectives.map((o) => [o.id, o])), [objectives]);
  const points = useMemo(() => new Map(map.nodes.map((n) => [n.objective.id, n])), [map]);

  // Progress rings fill in after the first paint.
  useEffect(() => {
    const frame = requestAnimationFrame(() => setDrawn(true));
    return () => cancelAnimationFrame(frame);
  }, []);

  const current = byId.get(hovered || selected) || objectives.find((o) => o.level === 'COMPANY') || objectives[0];
  const lit = hovered ? family(hovered, map.parentOf, map.children) : null;

  const supports = [];
  for (let up = map.parentOf.get(current.id); up && supports.length < 4; up = map.parentOf.get(up)) supports.push(byId.get(up));
  const supportedBy = (map.children.get(current.id) || []).length;

  return (
    <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_300px]">
      <div className="ws-card overflow-auto p-2" data-lenis-prevent>
        <svg
          viewBox={`0 0 ${map.size} ${map.size}`}
          className="mx-auto block h-auto w-full"
          style={{ maxWidth: map.size, minWidth: Math.min(map.size, 520), maxHeight: map.size <= 820 ? 'max(420px, calc(100vh - 270px))' : undefined }}
          role="group"
          aria-label="Goal alignment map"
          onPointerLeave={() => setHovered(null)}
        >
          {map.rings.map((r) => (
            <circle key={r} cx={map.centre} cy={map.centre} r={r} className="fill-none stroke-slate-200" strokeDasharray="2 7" />
          ))}

          {map.nodes.filter((n) => n.objective.id !== map.hubId).map(({ objective, x, y }) => {
            const parent = points.get(map.parentOf.get(objective.id));
            const on = lit?.has(objective.id);
            return (
              <line
                key={objective.id}
                x1={x} y1={y} x2={parent ? parent.x : map.centre} y2={parent ? parent.y : map.centre}
                className={`transition-opacity ${on ? 'stroke-slate-900' : 'stroke-slate-300'} ${lit && !on ? 'opacity-20' : ''}`}
                strokeWidth={on ? 2 : 1.3}
              />
            );
          })}

          {!map.hubId && (
            <g transform={`translate(${map.centre} ${map.centre})`}>
              <circle r="40" className="fill-slate-900" />
              <text className="fill-white text-[15px] font-semibold" textAnchor="middle" dominantBaseline="central">
                {initials({ name: companyName })}
              </text>
            </g>
          )}

          {map.nodes.map(({ objective, x, y }) => {
            const r = objective.id === map.hubId ? HUB_NODE : NODE[objective.level] || NODE.INDIVIDUAL;
            const length = 2 * Math.PI * (r + 5);
            const value = pct(objective);
            return (
              <g key={objective.id} transform={`translate(${x} ${y})`}>
                <g
                  role="button"
                  tabIndex={0}
                  aria-label={`${objective.title}, ${Math.round(value)}% complete`}
                  aria-pressed={current.id === objective.id}
                  className={`cursor-pointer outline-none transition-opacity [&:focus-visible>circle:first-child]:stroke-slate-900 ${lit && !lit.has(objective.id) ? 'opacity-25' : ''}`}
                  onPointerEnter={() => setHovered(objective.id)}
                  onFocus={() => setSelected(objective.id)}
                  onClick={() => setSelected(objective.id)}
                >
                  <circle r={r} className={`fill-white ${current.id === objective.id ? 'stroke-slate-900' : 'stroke-slate-300'}`} />
                  <circle
                    r={r + 5}
                    transform="rotate(-90)"
                    className={`fill-none ${RING_STROKE[objective.progress?.health] || 'stroke-slate-400'}`}
                    strokeWidth="3.5"
                    strokeLinecap="round"
                    strokeDasharray={length}
                    strokeDashoffset={drawn ? length * (1 - value / 100) : length}
                    style={{ transition: 'stroke-dashoffset 1s var(--ease-ws)' }}
                    opacity={value > 0 ? 1 : 0}
                  />
                  <text className="fill-slate-900 font-mono text-[12px]" textAnchor="middle" dominantBaseline="central">{Math.round(value)}%</text>
                  <text y={r + 21} className="fill-slate-600 text-[12px]" textAnchor="middle">{short(objective.title)}</text>
                </g>
              </g>
            );
          })}
        </svg>
      </div>

      <aside className="ws-card p-5 lg:sticky lg:top-4" aria-live="polite">
        <p className="text-xs text-slate-500">{LEVEL_LABELS[current.level]} goal · {current.owner?.name || 'No owner'}</p>
        <h2 className="mb-3 mt-1.5 text-lg font-semibold leading-snug text-slate-900">{current.title}</h2>
        <HealthBadge health={current.progress?.health} />
        <p className="mb-2 mt-4 font-mono text-4xl text-slate-900">{formatPct(current.progress?.progress_pct ?? 0)}</p>
        <ProgressBar value={pct(current)} elapsed={current.progress?.elapsed_pct} health={current.progress?.health} label={`Progress of ${current.title}`} thin />
        <p className="mt-2 text-xs text-slate-500">
          {current.progress?.key_result_count ?? 0} key results
          {current.progress?.elapsed_pct != null && ` · ${formatPct(Math.round(current.progress.elapsed_pct))} of the cycle passed`}
        </p>

        {supports.length > 0 && (
          <div className="mt-4">
            <p className="text-xs text-slate-500">Supports</p>
            {supports.map((o) => <p key={o.id} className="mt-1 text-sm text-slate-800">{o.title}</p>)}
          </div>
        )}
        {supportedBy > 0 && (
          <p className="mt-3 text-xs text-slate-500">{supportedBy} goal{supportedBy === 1 ? ' supports' : 's support'} this one.</p>
        )}
        <Link to={`/okrs/${current.id}`} className="ws-btn-secondary mt-5 w-full justify-center">Open goal</Link>
      </aside>
    </div>
  );
}
