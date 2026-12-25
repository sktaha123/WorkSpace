import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useAuth } from '../context/AuthContext';
import useLoad from '../hooks/useLoad';
import LoadFailed from '../components/LoadFailed';
import { usePermissions } from '../hooks/usePermissions';
import API from '../services/api';
import { Plus, Repeat } from 'lucide-react';
import toast from 'react-hot-toast';
import { RouteSkeleton } from '../components/SkeletonLoader';
import TaskVerificationModal from '../components/TaskVerificationModal';
import PageHeader from '../components/PageHeader';
import Overview from '../components/phone/Overview';
import Segmented from '../components/ui/Segmented';
import TaskBoard from '../components/tasks/TaskBoard';
import TaskList from '../components/tasks/TaskList';
import TaskPanel from '../components/tasks/TaskPanel';
import StuckSheet from '../components/tasks/StuckSheet';
import useStuck from '../hooks/useStuck';
import RepeatFields from '../components/tasks/RepeatFields';
import RepeatingTasks from '../components/tasks/RepeatingTasks';
import GoalSelect from '../components/okr/GoalSelect';
import { dueOf, STAGES } from '../components/tasks/taskMeta';
import { useConfirm } from '../context/confirmStore';
import { useIsPhone } from '../hooks/useIsPhone';
import Modal from '../components/Modal';
import { useLocation, useNavigate } from 'react-router-dom';
import { Spinner } from '../components/Brand';
import useMyTeam from '../hooks/useMyTeam';
import { followDay } from '../utils/repeat';

const TASK_PERMISSION_OPTIONS = [
  { key: 'can_create_subtasks', label: 'Add steps' },
  { key: 'can_edit_task', label: 'Edit the task' },
  { key: 'can_reassign_task', label: 'Give it to someone else' },
  { key: 'can_mark_complete', label: 'Mark it done' },
  { key: 'can_invite_collaborators', label: 'Invite others to help' },
  { key: 'requires_proof_of_work', label: 'Ask for a photo of the finished work' },
];

const EMPTY_TASK = {
  projectId: '',
  title: '',
  description: '',
  priority: 'MEDIUM',
  deadline: '',
  assignedTo: '',
  objectiveId: '', // '' helps the project's goal, if it has one
  repeat: null, // { frequency, weekdays }, see RepeatFields
  checklists: [],
  permissions: {
    can_create_subtasks: true,
    can_edit_task: true,
    can_reassign_task: false,
    can_mark_complete: true,
    can_invite_collaborators: false,
    requires_proof_of_work: false,
  },
};

const LAYOUT_KEY = 'ws_tasks_layout';
const savedLayout = () => { try { return localStorage.getItem(LAYOUT_KEY) === 'BOARD' ? 'BOARD' : 'LIST'; } catch { return 'LIST'; } };

export default function Tasks() {
  const confirm = useConfirm();
  const isPhone = useIsPhone();
  const { activeCompany, user, userRole } = useAuth();
  const companyId = activeCompany?.id;
  const location = useLocation();
  const { canCreateTask, isOwner, leadsDepartment } = usePermissions();
  const team = useMyTeam();

  const [tasks, setTasks] = useState([]);
  const [projects, setProjects] = useState([]);
  const [members, setMembers] = useState([]);

  // Filter state
  const [selectedProjectId, setSelectedProjectId] = useState(() => location.state?.projectId || '');

  // Modal State
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [newTask, setNewTask] = useState(EMPTY_TASK);
  const [submitting, setSubmitting] = useState(false);
  const [showRepeats, setShowRepeats] = useState(false);

  // Whose tasks, how they are laid out and which one is open. Employees only ever receive their own tasks.
  const [scope, setScope] = useState(null); // 'MINE' | 'ALL'; null picks for you
  const [layout, setLayout] = useState(savedLayout);
  const [openId, setOpenId] = useState(null);
  const [stage, setStage] = useState(null); // phones: the overview filters the list by stage
  const navigate = useNavigate();

  const load = useCallback(async () => {
    const [tasksRes, projRes, compRes] = await Promise.all([
      API.get(`/companies/${companyId}/tasks${selectedProjectId ? `?projectId=${selectedProjectId}` : ''}`),
      API.get(`/companies/${companyId}/projects`),
      API.get(`/companies/${companyId}`),
    ]);
    return () => {
      setTasks(tasksRes.data.tasks || []);
      setProjects(projRes.data.projects || []);
      setMembers(compRes.data.company?.company_members || []);
    };
  }, [companyId, selectedProjectId]);
  const { loading, failed, refreshing, reload } = useLoad(load, ['tasks', 'projects', 'company', 'okrs']);

  const [stuckTask, setStuckTask] = useState(null);
  const { busy: savingStuck, setStuck, goOn } = useStuck(companyId, () => reload({ quiet: true }));

  const lastProject = useRef(null); // the next task usually belongs to the same project
  const handleOpenCreateModal = () => {
    if (projects.length === 0) {
      // Tasks live inside projects, so the first one starts there.
      toast('Create a project first. Tasks live inside projects.');
      navigate('/projects', { state: { create: true } });
      return;
    }
    setNewTask({
      ...EMPTY_TASK,
      projectId: selectedProjectId || (projects.some((p) => p.id === lastProject.current) ? lastProject.current : projects[0]?.id) || '',
    });
    setIsCreateOpen(true);
  };

  const handleCreateTask = async (e) => {
    e.preventDefault();

    if (!newTask.projectId) {
      toast.error('Task creation failed: Please select a project.');
      return;
    }

    if (!newTask.assignedTo) {
      toast.error('Task creation failed: Please select an assignee.');
      return;
    }

    if (!newTask.title.trim()) {
      toast.error('Please enter a task title.');
      return;
    }

    if (newTask.repeat && !newTask.deadline) {
      toast.error('Choose the first due date.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await API.post(`/companies/${activeCompany.id}/tasks`, newTask);
      if (res.data.success) {
        toast.success(newTask.repeat ? 'Repeating task created' : 'Task created');
        lastProject.current = newTask.projectId;
        setIsCreateOpen(false);
        setNewTask(EMPTY_TASK);
        reload();
      }
    } catch (err) {
      console.error('Create task error:', err);
      toast.error(err.response?.data?.message || 'Failed to create task.');
    } finally {
      setSubmitting(false);
    }
  };

  // Verification Modal State
  const [verificationTask, setVerificationTask] = useState(null);

  const isCompanyAdmin = ['OWNER', 'ADMIN', 'MANAGER'].includes(userRole || '');
  // Who may mark this task done outright: company managers, or the assignee's department manager.
  const decides = (task) => isCompanyAdmin || team.has(task?.assigned_to);

  // Puts a task back where it was, with the steps that marking it done had ticked off.
  const undoDone = async (before) => {
    const base = `/companies/${activeCompany.id}/tasks`;
    try {
      await API.patch(`${base}/${before.id}/status`, { status: before.status });
      for (const step of (before.subtasks || []).filter((s) => s.status !== 'COMPLETED')) {
        await API.patch(`${base}/subtasks/${step.id}`, { status: step.status });
      }
      toast.success(`Task moved back to ${STAGES.find((col) => col.id === before.status)?.title || before.status}`);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not undo that.');
    }
    reload({ quiet: true });
  };
  const offerUndo = (text, before) => toast.success((t) => (
    <span className="flex items-center gap-3">
      {text}
      <button type="button" onClick={() => { toast.dismiss(t.id); undoDone(before); }} className="-my-2 -mr-2 px-2 py-2 font-semibold text-accent-text">Undo</button>
    </span>
  ), { duration: 6000 });

  const handleUpdateStatus = async (taskId, newStatus) => {
    const task = tasks.find(t => t.id === taskId);
    // Intercept employee status update if task requires proof of work
    if (!decides(task) && (newStatus === 'REVIEW' || newStatus === 'COMPLETED')) {
      const perms = task?.permissions || {};
      if (perms.requires_proof_of_work && task?.verification_status !== 'APPROVED') {
        setVerificationTask(task);
        return;
      }
    }

    try {
      const res = await API.patch(`/companies/${activeCompany.id}/tasks/${taskId}/status`, { status: newStatus });
      if (res.data.success) {
        // The server may send finished work to review instead of marking it done.
        const landed = res.data.task?.status || newStatus;
        setTasks(prev => prev.map(t => {
          if (t.id === taskId) {
            const updatedSubtasks = landed === 'COMPLETED'
              ? (t.subtasks || []).map(s => ({ ...s, status: 'COMPLETED' }))
              : t.subtasks;
            return { ...t, status: landed, subtasks: updatedSubtasks, stuck_reason: res.data.task?.stuck_reason ?? null };
          }
          return t;
        }));
        const text = `Task moved to ${STAGES.find((col) => col.id === landed)?.title || landed}`;
        if (landed === 'COMPLETED' && task && task.status !== 'COMPLETED') offerUndo(text, task);
        else toast.success(text);
      }
    } catch (err) {
      if (err.response?.data?.requiresProof && task) {
        setVerificationTask(task);
      } else {
        toast.error(err.response?.data?.message || 'Permission denied: Cannot update task status.');
      }
    }
  };

  const handleGoal = async (taskId, objectiveId) => {
    try {
      await API.patch(`/companies/${companyId}/tasks/${taskId}/status`, { objectiveId: objectiveId || null });
      await reload();
      toast.success('Goal saved');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not save the goal.');
    }
  };

  const handleAddSubtask = async (taskId, title) => {
    try {
      const res = await API.post(`/companies/${activeCompany.id}/tasks/${taskId}/subtasks`, { title });
      if (res.data.success) await reload();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not add the step.');
    }
  };

  const handleToggleSubtask = async (subtaskId, currentStatus) => {
    try {
      const nextStatus = currentStatus === 'COMPLETED' ? 'TODO' : 'COMPLETED';
      const res = await API.patch(`/companies/${activeCompany.id}/tasks/subtasks/${subtaskId}`, {
        status: nextStatus,
      });

      if (res.data.success) {
        setTasks(prev => prev.map(task => {
          if (!task.subtasks?.some(s => s.id === subtaskId)) return task;
          
          const updatedSubtasks = task.subtasks.map(subtask =>
            subtask.id === subtaskId ? { ...subtask, status: nextStatus } : subtask
          );
          
          const allCompleted = updatedSubtasks.every(s => s.status === 'COMPLETED');
          const targetStatus = decides(task) ? 'COMPLETED' : 'REVIEW';
          
          const newParentStatus = allCompleted ? targetStatus : (task.status === targetStatus || task.status === 'COMPLETED' ? 'IN_PROGRESS' : task.status);

          return {
            ...task,
            status: newParentStatus,
            subtasks: updatedSubtasks,
          };
        }));
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not update the step.');
    }
  };

  const handleDeleteSubtask = async (subtaskId) => {
    try {
      const res = await API.delete(`/companies/${activeCompany.id}/tasks/subtasks/${subtaskId}`);
      if (res.data.success) {
        setTasks(prev => prev.map(task => ({
          ...task,
          subtasks: task.subtasks?.filter(subtask => subtask.id !== subtaskId) || [],
        })));
        reload();
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not delete the step.');
    }
  };

  const handleDeleteTask = async ({ id: taskId, title, repeat }) => {
    const next = repeat && !repeat.paused ? ' The next one still comes. To end that, open Repeating.' : '';
    if (!(await confirm({ title: 'Delete this task?', message: `"${title}" and its steps will be deleted. This cannot be undone.${next}`, confirmLabel: 'Delete', tone: 'danger' }))) return;
    try {
      const res = await API.delete(`/companies/${activeCompany.id}/tasks/${taskId}`);
      if (res.data.success) {
        setTasks(prev => prev.filter(task => task.id !== taskId));
        setOpenId(null);
        toast.success('Task deleted');
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to delete task.');
    }
  };

  // "Create a task" from the top bar, Home or the command menu lands here.
  useEffect(() => {
    if (!location.state?.create || loading) return;
    if (canCreateTask) handleOpenCreateModal();
    navigate(location.pathname, { replace: true, state: null });
  }, [location.state, loading]); // eslint-disable-line react-hooks/exhaustive-deps

  // A task chosen in search opens here.
  useEffect(() => {
    const id = location.state?.openTask;
    if (!id || loading) return;
    if (tasks.some((task) => task.id === id)) setOpenId(id);
    else if (selectedProjectId) { setSelectedProjectId(''); return; } // hidden by the project filter: look again without it
    else toast.error('That task is no longer here.');
    navigate(location.pathname, { replace: true, state: null });
  }, [location.state, loading, tasks]); // eslint-disable-line react-hooks/exhaustive-deps

  if (loading) return <RouteSkeleton />;
  if (failed) return <LoadFailed onRetry={reload} />;

  const seesOthers = isCompanyAdmin || leadsDepartment;
  const activeScope = scope || (tasks.some(task => task.assigned_to === user?.id) ? 'MINE' : 'ALL');
  const boardTasks = seesOthers && activeScope === 'MINE' ? tasks.filter(task => task.assigned_to === user?.id) : tasks;
  const assignable = leadsDepartment ? members.filter(m => team.has(m.user_id)) : members;

  const chooseLayout = (value) => {
    setLayout(value);
    try { localStorage.setItem(LAYOUT_KEY, value); } catch { /* private mode: lasts for this visit only */ }
  };
  const openTask = tasks.find(task => task.id === openId) || null;
  const showsOthers = seesOthers && activeScope === 'ALL';
  const openTasks = boardTasks.filter(task => task.status !== 'COMPLETED');
  const overdue = openTasks.filter(task => dueOf(task)?.late).length;
  const dueToday = openTasks.filter(task => dueOf(task)?.text === 'Due today').length;
  const headline = [overdue && `${overdue} overdue`, dueToday && `${dueToday} due today`].filter(Boolean).join(', ')
    || (openTasks.length ? 'Nothing overdue or due today' : 'No open work');
  const listed = isPhone && stage ? boardTasks.filter(task => task.status === stage) : boardTasks;
  const View = layout === 'BOARD' && !isPhone ? TaskBoard : TaskList;

  // The fields of a new task. Phones ask for the essentials first, desktop shows everything.
  const projectField = (
    <div className="space-y-1.5">
      <label className="text-xs font-medium text-fg-2 flex items-center justify-between">
        <span>Project</span>
        <span className="text-2xs text-bad font-normal">Required</span>
      </label>
      <select
        value={newTask.projectId}
        onChange={e => setNewTask({ ...newTask, projectId: e.target.value })}
        className="ws-input"
        required
      >
        <option value="" disabled>Select project...</option>
        {projects.map(p => (
          <option key={p.id} value={p.id}>{p.name}</option>
        ))}
      </select>
    </div>
  );
  const titleField = (
    <div className="space-y-1.5">
      <label className="text-xs font-medium text-fg-2 flex items-center justify-between">
        <span>Task title</span>
        <span className="text-2xs text-bad font-normal">Required</span>
      </label>
      <input
        type="text"
        value={newTask.title}
        onChange={e => setNewTask({ ...newTask, title: e.target.value })}
        placeholder="e.g. Draft the launch email"
        className="ws-input"
        required
        data-autofocus
      />
    </div>
  );
  const descriptionField = (
    <div className="space-y-1.5">
      <label className="text-xs font-medium text-fg-2">Description</label>
      <textarea
        rows={3}
        value={newTask.description}
        onChange={e => setNewTask({ ...newTask, description: e.target.value })}
        placeholder="What a finished job looks like"
        className="ws-input resize-none"
      />
    </div>
  );
  const assigneeField = (
    <div className="space-y-1.5">
      <label className="text-xs font-medium text-fg-2">Assigned to</label>
      <select
        value={newTask.assignedTo}
        onChange={e => setNewTask({ ...newTask, assignedTo: e.target.value })}
        className="ws-input"
        required
      >
        <option value="" disabled>Select...</option>
        {assignable.map(m => {
          const p = m.profiles || {};
          return (
            <option key={m.user_id} value={m.user_id}>
              {p.name || p.username} ({m.role})
            </option>
          );
        })}
      </select>
    </div>
  );
  const priorityField = (
    <div className="space-y-1.5">
      <label className="text-xs font-medium text-fg-2">Priority</label>
      <select
        value={newTask.priority}
        onChange={e => setNewTask({ ...newTask, priority: e.target.value })}
        className="ws-input"
      >
        <option value="LOW">Low</option>
        <option value="MEDIUM">Medium</option>
        <option value="HIGH">High</option>
        <option value="CRITICAL">Critical</option>
      </select>
    </div>
  );
  const dueField = (
    <div className="space-y-1.5">
      <label htmlFor="new-task-due" className="text-xs font-medium text-fg-2">{newTask.repeat ? 'First due date' : 'Due date'}</label>
      <input
        id="new-task-due"
        type="date"
        required={Boolean(newTask.repeat)}
        value={newTask.deadline}
        onChange={e => setNewTask({ ...newTask, deadline: e.target.value, repeat: followDay(newTask.repeat, newTask.deadline, e.target.value) })}
        className="ws-input"
      />
    </div>
  );
  const repeatField = <RepeatFields id="new-task-repeat" value={newTask.repeat} onChange={repeat => setNewTask({ ...newTask, repeat })} day={newTask.deadline} />;
  const goalField = (
    <GoalSelect
      id="new-task-goal" companyId={companyId} value={newTask.objectiveId} inherited={projects.find(p => p.id === newTask.projectId)?.objective_id}
      onChange={objectiveId => setNewTask({ ...newTask, objectiveId })}
    />
  );
  const permissionFields = (
    <div className="grid grid-cols-1 gap-3">
      {TASK_PERMISSION_OPTIONS.map(opt => (
        <label 
          key={opt.key} 
          className="flex items-center gap-2.5 text-xs text-fg-2 cursor-pointer select-none hover:text-fg transition-colors"
        >
          <input
            type="checkbox"
            checked={newTask.permissions[opt.key]}
            onChange={e => setNewTask({
              ...newTask,
              permissions: { ...newTask.permissions, [opt.key]: e.target.checked }
            })}
            className="h-4 w-4 rounded accent-accent"
          />
          <span className="font-medium">{opt.label}</span>
        </label>
      ))}
    </div>
  );

  return (
    <div className="w-full px-4 sm:px-6 lg:px-8 py-4 sm:py-6">
      
        <div className="space-y-5 sm:space-y-6">
          <PageHeader
            title="My work"
            description="What to do, in order of what is due first."
            actions={
              <>
                {seesOthers && (
                  <Segmented label="Whose tasks" value={activeScope} onChange={setScope} options={[{ value: 'MINE', label: isPhone ? 'Mine' : 'Assigned to me' }, { value: 'ALL', label: leadsDepartment ? 'My team' : 'Everyone' }]} />
                )}
                {!isPhone && (
                  <Segmented label="Layout" value={layout} onChange={chooseLayout} options={[{ value: 'LIST', label: 'List' }, { value: 'BOARD', label: 'Board' }]} />
                )}
                <select
                  aria-label="Project"
                  value={selectedProjectId}
                  onChange={e => setSelectedProjectId(e.target.value)}
                  className="ws-input max-lg:min-w-0 max-lg:flex-1 lg:!w-44"
                >
                  <option value="">All projects</option>
                  {projects.map(p => (
                    <option key={p.id} value={p.id}>{p.name}</option>
                  ))}
                </select>
                {canCreateTask && (
                  <button type="button" onClick={() => setShowRepeats(true)} aria-label="Repeating tasks" className="ws-btn-secondary shrink-0">
                    <Repeat className="h-4 w-4" /> <span className="max-lg:sr-only">Repeating</span>
                  </button>
                )}
                {canCreateTask && (
                  <button onClick={handleOpenCreateModal} className="ws-btn-primary shrink-0 max-lg:hidden">
                    <Plus className="w-4 h-4" />
                    <span>New task</span>
                  </button>
                )}
              </>
            }
          />

          <Overview
            headline={headline}
            segments={STAGES.map((s) => ({ key: s.id, label: s.title, bar: s.bar, value: boardTasks.filter(task => task.status === s.id).length }))}
            selected={stage}
            onSelect={setStage}
          />

          <div aria-busy={refreshing} className={`transition-opacity delay-150 ${refreshing ? 'opacity-50' : ''}`}>
            <View tasks={listed} showPerson={showsOthers} decides={decides} onOpen={setOpenId} onMove={handleUpdateStatus} />
          </div>
        </div>

      <TaskPanel
        task={openTask}
        companyId={companyId}
        onGoal={handleGoal}
        decides={openTask ? Boolean(decides(openTask)) : false}
        canDelete={Boolean(openTask) && (isCompanyAdmin || (leadsDepartment && openTask.created_by === user?.id))}
        isMine={!isOwner && openTask?.assigned_to === user?.id}
        onStuck={setStuckTask}
        onGoOn={goOn}
        onClose={() => setOpenId(null)}
        onMove={handleUpdateStatus}
        onAddSubtask={handleAddSubtask}
        onToggleSubtask={handleToggleSubtask}
        onDeleteSubtask={handleDeleteSubtask}
        onDelete={handleDeleteTask}
      />

      <Modal isOpen={isCreateOpen} onClose={() => setIsCreateOpen(false)} title="New task" variant="sheet">
            <form onSubmit={handleCreateTask} className="space-y-6">
              {isPhone ? (
                <>
                  <div className="space-y-4">
                    {titleField}
                    {assigneeField}
                    {dueField}
                    {repeatField}
                    {projectField}
                  </div>
                  <details>
                    <summary className="cursor-pointer text-sm font-medium text-fg-2">More details</summary>
                    <div className="mt-4 space-y-4">
                      {descriptionField}
                      {priorityField}
                      {goalField}
                      <p className="text-xs font-medium text-fg-2">What the assignee may do</p>
                      {permissionFields}
                    </div>
                  </details>
                </>
              ) : (
                <>
                  <div className="space-y-4">
                    {projectField}
                    {titleField}
                    {descriptionField}
                    {goalField}
                  </div>
                  <hr className="border-line" />
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    {assigneeField}
                    {priorityField}
                    {dueField}
                  </div>
                  {repeatField}
                  <details>
                    <summary className="cursor-pointer text-sm font-medium text-fg-2 hover:text-fg">What the assignee may do</summary>
                    <div className="mt-3">{permissionFields}</div>
                  </details>
                </>
              )}

              {/* --- Footer Action Buttons --- */}
              <div className="flex flex-col-reverse sm:flex-row justify-end gap-2 pt-2 border-t border-line">
                <button
                  type="button"
                  onClick={() => setIsCreateOpen(false)}
                  className="ws-btn-secondary w-full sm:w-auto"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="ws-btn-primary w-full sm:w-auto"
                >
                  {submitting ? <><Spinner className="w-4" /> Creating…</> : 'Create task'}
                </button>
              </div>
            </form>
      </Modal>

      {showRepeats && <RepeatingTasks companyId={companyId} people={assignable} onClose={() => setShowRepeats(false)} />}

      {stuckTask && <StuckSheet task={stuckTask} busy={savingStuck} onSend={setStuck} onClose={() => setStuckTask(null)} />}

      {/* Proof of Work Modal */}
      <TaskVerificationModal
        isOpen={!!verificationTask}
        onClose={() => setVerificationTask(null)}
        task={verificationTask}
        activeCompanyId={activeCompany?.id}
        onSuccess={(updatedTask) => {
          setTasks(prev => prev.map(t => t.id === updatedTask.id ? { ...t, ...updatedTask } : t));
          reload();
        }}
      />
    </div>
  );
}