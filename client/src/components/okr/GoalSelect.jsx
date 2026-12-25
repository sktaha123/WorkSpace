import { useEffect, useState } from 'react';
import { okrApi } from '../../services/okrApi';
import { LEVEL_LABELS } from '../../utils/okr';
import useFeatures from '../../hooks/useFeatures';

/**
 * Picks the goal a project or task helps: open goals of the running cycles. Shows nothing when the company has no goals or does not use them.
 *  - value: a goal id or ''. onChange gets the new id or ''.
 *  - current: { id, title } of the saved goal, so an archived one stays visible and chosen.
 *  - inherited: the id of the project's goal, which a task helps when it has none of its own.
 *  - render(select): optional, draws the select inside a row of the caller's; otherwise it gets a label above it.
 */
export default function GoalSelect({ id, companyId, value, onChange, current = null, inherited = null, disabled = false, className = 'ws-input w-full', render }) {
  const on = useFeatures()('GOALS');
  const [goals, setGoals] = useState(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!companyId || !on) return undefined;
    let cancelled = false;
    Promise.all([okrApi.listCycles(companyId), okrApi.listObjectives(companyId)])
      .then(([{ cycles = [] }, { objectives = [] }]) => {
        const running = new Set(cycles.filter((c) => c.status !== 'CLOSED').map((c) => c.id));
        if (!cancelled) setGoals(objectives.filter((o) => o.status !== 'ARCHIVED' && running.has(o.cycle_id)));
      })
      .catch((err) => { console.error('Load goals:', err); if (!cancelled) { setGoals([]); setFailed(true); } });
    return () => { cancelled = true; };
  }, [companyId, on]);

  if (!on || (goals && goals.length === 0 && !value && !failed)) return null;
  const options = current && !goals?.some((g) => g.id === current.id) ? [current, ...(goals || [])] : goals || [];
  const projectGoal = inherited && goals?.find((g) => g.id === inherited);
  const none = !inherited ? 'No goal' : projectGoal ? `Same as the project: ${projectGoal.title}` : 'Same as the project';

  const select = (
    <select id={id} value={value || ''} onChange={(e) => onChange(e.target.value)} disabled={disabled || !goals} className={className}>
      <option value="">{none}</option>
      {options.map((g) => <option key={g.id} value={g.id}>{g.title}{g.level && g.level !== 'COMPANY' ? ` (${LEVEL_LABELS[g.level]})` : ''}</option>)}
    </select>
  );
  if (render) return render(select);
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="block text-xs font-medium text-fg-2">Goal it helps</label>
      {select}
      {failed && <p className="text-xs text-fg-3">Goals did not load. You can choose one later.</p>}
    </div>
  );
}
