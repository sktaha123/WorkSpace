import GoalSelect from '../okr/GoalSelect';
import { PRIORITY_LABELS } from '../../utils/project';

/** The fields a project has, shared by the create form and the edit form. `value` holds them, `onChange` gets the whole new value.
 * `goal` is the saved goal, if any. */
export default function ProjectFields({ value, onChange, companyId, goal }) {
  const set = (key) => (e) => onChange({ ...value, [key]: e.target.value });
  const label = 'block font-medium text-fg-2';

  return (
    <>
      <div className="space-y-1">
        <label htmlFor="project-name" className={label}>Project name *</label>
        <input id="project-name" type="text" required value={value.name} onChange={set('name')} className="ws-input w-full" placeholder="e.g. Mobile app redesign" data-autofocus />
      </div>

      <div className="space-y-1">
        <label htmlFor="project-description" className={label}>Description</label>
        <textarea id="project-description" rows={3} value={value.description} onChange={set('description')} className="ws-input w-full resize-none" placeholder="Project scope and deliverables..." />
      </div>

      <div className="space-y-1">
        <label htmlFor="project-priority" className={label}>Priority</label>
        <select id="project-priority" value={value.priority} onChange={set('priority')} className="ws-input w-full">
          {Object.entries(PRIORITY_LABELS).map(([key, name]) => <option key={key} value={key}>{name}</option>)}
        </select>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1">
          <label htmlFor="project-budget" className={label}>Budget ($)</label>
          <input id="project-budget" type="number" min="0" step="any" value={value.budget} onChange={set('budget')} className="ws-input w-full" placeholder="15000" />
        </div>
        <div className="space-y-1">
          <label htmlFor="project-deadline" className={label}>Deadline</label>
          <input id="project-deadline" type="date" value={value.deadline} onChange={set('deadline')} className="ws-input w-full" />
        </div>
      </div>

      <GoalSelect id="project-goal" companyId={companyId} value={value.objectiveId} current={goal} onChange={(objectiveId) => onChange({ ...value, objectiveId })} />
    </>
  );
}
