import { followDay } from '../../utils/repeat';
import { CameraIcon } from '../Icons';
import GoalSelect from '../okr/GoalSelect';
import RepeatFields from './RepeatFields';
import NewSteps from './NewSteps';
import ItemsField from '../work/ItemsField';
import DetailFields from '../work/DetailFields';
import useServices from '../../hooks/useServices';
import CustomerField from '../customers/CustomerField';
import DueDay from './DueDay';
import useFeatures from '../../hooks/useFeatures';
import { useAuth } from '../../context/AuthContext';
import { WORKPLACES, workplaceOf } from '../../utils/levels';

const MAY = [
  { key: 'can_create_subtasks', label: 'Add steps' },
  { key: 'can_edit_task', label: 'Change the title and details' },
  { key: 'can_reassign_task', label: 'Give it to someone else' },
  { key: 'can_mark_complete', label: 'Mark it done' },
  { key: 'can_invite_collaborators', label: 'Invite others to help' },
];
const LABEL = 'text-xs font-medium text-fg-2';
const nameOf = (m) => `${m.profiles?.name || m.profiles?.username} (${String(m.role).charAt(0)}${String(m.role).slice(1).toLowerCase()})`;

/**
 * The fields of a task (docs/creating-tasks.md): what someone says when they hand out work, then the rest.
 * `editing`: the task exists. What it repeats, helps and allows is not asked again; `sent` work also keeps its person
 * and its photo rule until it is decided. `hasSteps`: it has steps, which are changed in the task itself.
 */
export default function TaskFields({ value, onChange, people, projects, companyId, editing = false, sent = false, hasSteps = false }) {
  const has = useFeatures();
  const { activeCompany } = useAuth();
  const { sees, services } = useServices(companyId);
  const examples = workplaceOf(activeCompany) || WORKPLACES[0];
  const id = editing ? 'edit-task' : 'new-task';
  const set = (more) => onChange({ ...value, ...more });
  const setDay = (deadline) => set({ deadline, ...(!editing && { repeat: followDay(value.repeat, value.deadline, deadline) }) });
  const allow = (key, on) => set({ permissions: { ...value.permissions, [key]: on } });

  const description = (
    <div className="space-y-1.5">
      <label htmlFor={`${id}-description`} className={LABEL}>Description</label>
      <textarea id={`${id}-description`} rows={3} value={value.description} onChange={(e) => set({ description: e.target.value })} placeholder="What a finished job looks like" className="ws-input resize-none" />
    </div>
  );
  const priority = (
    <div className="space-y-1.5">
      <label htmlFor={`${id}-priority`} className={LABEL}>Priority</label>
      <select id={`${id}-priority`} value={value.priority} onChange={(e) => set({ priority: e.target.value })} className="ws-input">
        <option value="LOW">Low</option>
        <option value="MEDIUM">Medium</option>
        <option value="HIGH">High</option>
        <option value="CRITICAL">Critical</option>
      </select>
    </div>
  );

  return (
    <>
      <div className="space-y-4">
        <div className="space-y-1.5">
          <label htmlFor={`${id}-title`} className={LABEL}>What needs to be done</label>
          <input id={`${id}-title`} value={value.title} onChange={(e) => set({ title: e.target.value })} placeholder={examples.example} className="ws-input" required data-autofocus />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <label htmlFor={`${id}-person`} className={LABEL}>Who does it</label>
            <select id={`${id}-person`} value={value.assignedTo} onChange={(e) => set({ assignedTo: e.target.value })} disabled={sent} className="ws-input" required>
              <option value="" disabled>Select...</option>
              {people.map((m) => <option key={m.user_id} value={m.user_id}>{nameOf(m)}</option>)}
            </select>
          </div>
          <div className="space-y-1.5">
            <label htmlFor={`${id}-due`} className={LABEL}>{value.repeat ? 'First due date' : 'Due date'}</label>
            <input
              id={`${id}-due`} type="date" required={Boolean(value.repeat)} value={value.deadline} className="ws-input"
              onChange={(e) => setDay(e.target.value)}
            />
            <DueDay value={value.deadline} onChange={setDay} />
          </div>
        </div>
        <div className="space-y-1.5">
          <label htmlFor={`${id}-customer`} className={LABEL}>Customer <span className="font-normal text-fg-3">(optional)</span></label>
          <CustomerField id={`${id}-customer`} companyId={companyId} value={value.customer} onChange={(customer) => set({ customer })} placeholder={examples.customer} />
        </div>
        {sees && (services.length > 0 || value.items.length > 0) && (
          <div className="space-y-1.5">
            <label htmlFor={`${id}-items`} className={LABEL}>Price <span className="font-normal text-fg-3">(optional)</span></label>
            <ItemsField id={`${id}-items`} items={value.items} services={services} onChange={(items) => set({ items, ...(!value.title.trim() && items.length === 1 && { title: items[0].name }) })} />
          </div>
        )}
        <DetailFields id={id} value={value.details} onChange={(details) => set({ details })} />
        {!sent && (
          <label className="flex min-h-14 cursor-pointer items-center gap-3 border-y border-line py-3">
            <CameraIcon className="h-6 w-6 shrink-0 text-fg-2" />
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-medium text-fg">Ask for a photo</span>
              <span className="block text-xs text-fg-3">They send one when the work is finished.</span>
            </span>
            <input type="checkbox" checked={Boolean(value.permissions.requires_proof_of_work)} onChange={(e) => allow('requires_proof_of_work', e.target.checked)} className="h-5 w-5 shrink-0 accent-accent" />
          </label>
        )}
        {!editing && <NewSteps id={`${id}-steps`} companyId={companyId} value={value} onChange={set} />}
        {editing && !sent && hasSteps && (
          <label className="flex min-h-14 cursor-pointer items-center gap-3 border-b border-line pb-3">
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-medium text-fg">All steps must be ticked</span>
              <span className="block text-xs text-fg-3">The work cannot be sent before that.</span>
            </span>
            <input type="checkbox" checked={Boolean(value.permissions.requires_steps)} onChange={(e) => allow('requires_steps', e.target.checked)} className="h-5 w-5 shrink-0 accent-accent" />
          </label>
        )}
        {editing && description}
        {editing && priority}
        {!editing && <RepeatFields id={`${id}-repeat`} value={value.repeat} onChange={(repeat) => set({ repeat })} day={value.deadline} />}
        {has('PROJECTS') && projects.length > 0 && (
          <div className="space-y-1.5">
            <label htmlFor={`${id}-project`} className={LABEL}>Project</label>
            <select id={`${id}-project`} value={value.projectId} onChange={(e) => set({ projectId: e.target.value })} className="ws-input">
              <option value="">No project</option>
              {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          </div>
        )}
      </div>
      {!editing && (
        <details>
          <summary className="cursor-pointer text-sm font-medium text-fg-2 hover:text-fg">More details</summary>
          <div className="mt-4 space-y-4">
            {description}
            {priority}
            <GoalSelect
              id={`${id}-goal`} companyId={companyId} value={value.objectiveId} inherited={projects.find((p) => p.id === value.projectId)?.objective_id}
              onChange={(objectiveId) => set({ objectiveId })}
            />
            <p className={LABEL}>What the person who does it may do</p>
            <div className="grid grid-cols-1 gap-3">
              {MAY.map(({ key, label }) => (
                <label key={key} className="flex cursor-pointer select-none items-center gap-2.5 text-xs font-medium text-fg-2 transition-colors hover:text-fg">
                  <input type="checkbox" checked={value.permissions[key]} onChange={(e) => allow(key, e.target.checked)} className="h-4 w-4 rounded accent-accent" />
                  {label}
                </label>
              ))}
            </div>
          </div>
        </details>
      )}
    </>
  );
}
