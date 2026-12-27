import React, { useState, useEffect, useCallback } from 'react';
import { useAuth } from '../context/AuthContext';
import useLoad from '../hooks/useLoad';
import LoadFailed from '../components/LoadFailed';
import { usePermissions } from '../hooks/usePermissions';
import API from '../services/api';
import { Plus, ListChecks, Repeat, SlidersHorizontal } from 'lucide-react';
import toast from 'react-hot-toast';
import { RouteSkeleton } from '../components/SkeletonLoader';
import SendWork from '../components/photos/SendWork';
import MoreMenu from '../components/ui/MoreMenu';
import Filters, { FilterField } from '../components/ui/Filters';
import PageHeader from '../components/PageHeader';
import Overview from '../components/phone/Overview';
import Segmented from '../components/ui/Segmented';
import TaskBoard from '../components/tasks/TaskBoard';
import TaskList from '../components/tasks/TaskList';
import TaskPanel from '../components/tasks/TaskPanel';
import StuckSheet from '../components/tasks/StuckSheet';
import useStuck from '../hooks/useStuck';
import EditTask from '../components/tasks/EditTask';
import TaskFields from '../components/tasks/TaskFields';
import RepeatingTasks from '../components/tasks/RepeatingTasks';
import Checklists from '../components/tasks/Checklists';
import useStages from '../hooks/useStages';
import { detailsLeft, detailsLeftText, stageOf } from '../utils/work';
import { dueOf, NEW_TASK_PERMISSIONS, stepsLeftText, stepsToTick } from '../components/tasks/taskMeta';
import { useConfirm } from '../context/confirmStore';
import { useIsPhone } from '../hooks/useIsPhone';
import Modal from '../components/Modal';
import { useLocation, useNavigate } from 'react-router-dom';
import { Spinner } from '../components/Brand';
import useMyTeam from '../hooks/useMyTeam';
import useFeatures from '../hooks/useFeatures';
import { offerUndo } from '../utils/undo';
import { workplaceOf } from '../utils/levels';

const EMPTY_TASK = {
  projectId: '',
  title: '',
  customer: '',
  description: '',
  priority: 'MEDIUM',
  deadline: '',
  assignedTo: '',
  objectiveId: '', // '' helps the project's goal, if it has one
  repeat: null, // { frequency, weekdays }, see RepeatFields
  steps: [],
  mustTick: true, // all steps before it can be sent
  keepSteps: false, // as a checklist
  items: [], // what is charged, see ItemsField
  details: {}, // the company's own, see DetailFields
  permissions: NEW_TASK_PERMISSIONS,
};

const LAYOUT_KEY = 'ws_tasks_layout';
const savedLayout = () => { try { return localStorage.getItem(LAYOUT_KEY) === 'BOARD' ? 'BOARD' : 'LIST'; } catch { return 'LIST'; } };

export default function Tasks() {
  const confirm = useConfirm();
  const isPhone = useIsPhone();
  const { activeCompany, user, userRole } = useAuth();
  const companyId = activeCompany?.id;
  const location = useLocation();
  const { canCreateTask, isOwner, leadsDepartment, may, mayAll } = usePermissions();
  const team = useMyTeam();
  const has = useFeatures();
  const stages = useStages();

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
  const [showChecklists, setShowChecklists] = useState(false);

  // Whose tasks, how they are laid out and which one is open. Employees only ever receive their own tasks.
  const [scope, setScope] = useState(() => location.state?.scope || null); // 'MINE' | 'ALL'; null picks for you
  const [layout, setLayout] = useState(savedLayout);
  const [openId, setOpenId] = useState(null);
  const closeTask = useCallback(() => setOpenId(null), []);
  const [stage, setStage] = useState(null); // phones: the overview filters the list by stage
  const navigate = useNavigate();

  const [withOlder, setWithOlder] = useState(false); // finished work older than 30 days too
  const [older, setOlder] = useState(0); // how many of those are not here

  const load = useCallback(async () => {
    const params = { projectId: selectedProjectId || undefined, finished: withOlder ? undefined : 'recent' };
    const [tasksRes, projRes, compRes] = await Promise.all([
      API.get(`/companies/${companyId}/tasks`, { params }),
      API.get(`/companies/${companyId}/projects`),
      API.get(`/companies/${companyId}`),
    ]);
    return () => {
      setTasks(tasksRes.data.tasks || []);
      setOlder(tasksRes.data.older || 0);
      setProjects(projRes.data.projects || []);
      setMembers(compRes.data.company?.company_members || []);
    };
  }, [companyId, selectedProjectId, withOlder]);
  const { loading, failed, refreshing, checked, reload } = useLoad(load, ['tasks', 'projects', 'company', 'okrs']);

  const [editing, setEditing] = useState(false); // the open task
  const [stuckTask, setStuckTask] = useState(null);
  const { busy: savingStuck, setStuck, goOn } = useStuck(companyId, () => reload({ quiet: true }));

  const [suggestion, setSuggestion] = useState(null); // the one this new task comes from

  const handleOpenCreateModal = (from = null, customer = '') => {
    setSuggestion(from);
    setNewTask({
      ...EMPTY_TASK,
      customer,
      permissions: { ...EMPTY_TASK.permissions, requires_proof_of_work: Boolean(workplaceOf(activeCompany)?.photo) },
      projectId: selectedProjectId || '',
      ...(from && { title: from.title, customer: from.customer || '', description: from.note || '', assignedTo: from.created_by }),
    });
    setIsCreateOpen(true);
  };

  const handleCreateTask = async (e) => {
    e.preventDefault();

    if (!newTask.assignedTo) {
      toast.error('Choose who does it.');
      return;
    }

    if (!newTask.title.trim()) {
      toast.error('Give the task a name.');
      return;
    }

    if (newTask.repeat && !newTask.deadline) {
      toast.error('Choose the first due date.');
      return;
    }

    setSubmitting(true);
    try {
      const { mustTick, keepSteps, ...form } = newTask;
      const steps = form.steps.map((s) => s.trim()).filter(Boolean);
      const permissions = { ...form.permissions, requires_steps: mustTick && steps.length > 0 };
      const res = await API.post(`/companies/${activeCompany.id}/tasks`, { ...form, steps, permissions, suggestionId: suggestion?.id });
      if (res.data.success) {
        toast.success(newTask.repeat ? 'Repeating task created' : 'Task created');
        setIsCreateOpen(false);
        if (keepSteps && steps.length) {
          API.post(`/companies/${activeCompany.id}/tasks/checklists`, { name: form.title.trim().slice(0, 80), steps })
            .catch((err) => toast.error(err.response?.data?.message || 'The task was created, but the checklist was not saved.'));
        }
        setNewTask(EMPTY_TASK);
        reload();
      }
    } catch (err) {
      console.error('Create task error:', err);
      toast.error(err.response?.data?.message || 'Could not create the task. Try again.');
    } finally {
      setSubmitting(false);
    }
  };

  // Verification Modal State
  const [verificationTask, setVerificationTask] = useState(null);

  const isCompanyAdmin = ['OWNER', 'ADMIN', 'MANAGER'].includes(userRole || '');
  // The server says what this person may do with each task. Without that (a moment after an update) the old rule shows.
  const rights = (task) => {
    const old = isCompanyAdmin || team.has(task?.assigned_to);
    return task?.rights || { can_edit: old, can_approve: old, can_delete: isCompanyAdmin || (leadsDepartment && task?.created_by === user?.id) };
  };
  const decides = (task) => rights(task).can_approve; // may mark it done outright
  const moves = (task) => [task?.assigned_to, task?.created_by].includes(user?.id) || rights(task).can_edit || rights(task).can_approve;

  // Only a company with steps of its own needs to say which one.
  const moveBody = (to) => (activeCompany.stages ? { stage: to.id } : { status: to.kind });
  // Puts a task back where it was, with the steps that marking it done had ticked off.
  const undoMove = async (before) => {
    const base = `/companies/${activeCompany.id}/tasks`;
    try {
      await API.patch(`${base}/${before.id}/status`, moveBody(stageOf(stages, before)));
      for (const step of (before.subtasks || []).filter((s) => s.status !== 'COMPLETED')) {
        await API.patch(`${base}/subtasks/${step.id}`, { status: step.status });
      }
      toast.success(`Task moved back to ${stageOf(stages, before).title}`);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not undo that.');
    }
    reload({ quiet: true });
  };
  const handleUpdateStatus = async (taskId, stageId) => {
    const task = tasks.find(t => t.id === taskId);
    const target = stages.find((s) => s.id === stageId);
    const newStatus = target.kind;
    // Intercept employee status update if task requires proof of work
    if (!decides(task) && (newStatus === 'REVIEW' || newStatus === 'COMPLETED')) {
      const left = stepsToTick(task);
      if (left) { toast.error(stepsLeftText(left)); setOpenId(taskId); return; }
      const missing = detailsLeft(activeCompany, task);
      if (missing.length) { toast.error(detailsLeftText(missing)); setOpenId(taskId); return; }
      const perms = task?.permissions || {};
      if (perms.requires_proof_of_work && task?.verification_status !== 'APPROVED') {
        setVerificationTask(task);
        return;
      }
    }

    // Shown at once; put back if the server says no.
    const show = (status, stage) => setTasks((prev) => prev.map((t) => (t.id === taskId ? { ...t, status, stage } : t)));
    if (task) show(newStatus, target.id);
    try {
      const res = await API.patch(`/companies/${activeCompany.id}/tasks/${taskId}/status`, moveBody(target));
      if (res.data.success) {
        // The server may send finished work to review instead of marking it done.
        const landed = res.data.task?.status || newStatus;
        const stage = res.data.task?.stage ?? null;
        setTasks(prev => prev.map(t => {
          if (t.id === taskId) {
            const updatedSubtasks = landed === 'COMPLETED'
              ? (t.subtasks || []).map(s => ({ ...s, status: 'COMPLETED' }))
              : t.subtasks;
            return { ...t, status: landed, stage, subtasks: updatedSubtasks, stuck_reason: res.data.task?.stuck_reason ?? null };
          }
          return t;
        }));
        const text = `Task moved to ${stageOf(stages, { status: landed, stage }).title}`;
        if (task && task.status !== 'COMPLETED' && landed !== task.status) offerUndo(text, () => undoMove(task));
        else toast.success(text);
      }
    } catch (err) {
      if (task) show(task.status, task.stage);
      if (err.response?.data?.requiresProof && task) {
        setVerificationTask(task);
      } else {
        toast.error(err.response?.data?.message || 'Could not move the task. Try again.');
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
    const nextStatus = currentStatus === 'COMPLETED' ? 'TODO' : 'COMPLETED';
    const show = (status) => setTasks((prev) => prev.map((t) => (t.subtasks?.some((s) => s.id === subtaskId)
      ? { ...t, subtasks: t.subtasks.map((s) => (s.id === subtaskId ? { ...s, status } : s)) } : t)));
    show(nextStatus);
    try {
      const res = await API.patch(`/companies/${activeCompany.id}/tasks/subtasks/${subtaskId}`, {
        status: nextStatus,
      });

      if (res.data.success) {
        setTasks(prev => prev.map(task => {
          if (!task.subtasks?.some(s => s.id === subtaskId)) return task;
          
          const updatedSubtasks = task.subtasks.map(subtask =>
            subtask.id === subtaskId ? { ...subtask, status: nextStatus, done_at: res.data.subtask?.done_at } : subtask
          );
          
          const allCompleted = updatedSubtasks.every(s => s.status === 'COMPLETED');
          const targetStatus = decides(task) ? 'COMPLETED' : 'REVIEW';
          
          // As on the server: the last tick sends the work, unless a photo is still missing or all steps are a rule.
          const sends = allCompleted && !task.permissions?.requires_steps && !res.data.requiresProof && !res.data.held;
          const newParentStatus = sends ? targetStatus : !allCompleted && task.status === 'COMPLETED' ? 'IN_PROGRESS' : task.status;

          return {
            ...task,
            status: newParentStatus,
            subtasks: updatedSubtasks,
          };
        }));
      }
    } catch (err) {
      show(currentStatus);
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
      toast.error(err.response?.data?.message || 'Could not delete the task. Try again.');
    }
  };

  // "Create a task" from the top bar, Home or the command menu lands here.
  useEffect(() => {
    if (!location.state?.create || loading) return;
    if (canCreateTask) handleOpenCreateModal(location.state.suggestion, location.state.customer);
    navigate(location.pathname, { replace: true, state: null });
  }, [location.state, loading]); // eslint-disable-line react-hooks/exhaustive-deps

  // A task chosen in search opens here.
  useEffect(() => {
    const id = location.state?.openTask;
    if (!id || loading) return;
    if (tasks.some((task) => task.id === id)) { setOpenId(id); setEditing(Boolean(location.state.edit)); }
    else if (selectedProjectId) { setSelectedProjectId(''); return; } // hidden by the project filter: look again without it
    else if (checked && older) { setWithOlder(true); return; } // finished long ago
    else if (!checked) return; // the list may be from memory: the server's answer decides
    else toast.error('That task is no longer here.');
    navigate(location.pathname, { replace: true, state: null });
  }, [location.state, loading, tasks, checked, older]); // eslint-disable-line react-hooks/exhaustive-deps

  if (loading) return <RouteSkeleton />;
  if (failed) return <LoadFailed onRetry={reload} />;

  const seesOthers = isCompanyAdmin || leadsDepartment;
  const activeScope = scope || (tasks.some(task => task.assigned_to === user?.id) ? 'MINE' : 'ALL');
  const boardTasks = seesOthers && activeScope === 'MINE' ? tasks.filter(task => task.assigned_to === user?.id) : tasks;
  const assignable = !mayAll('TASKS_GIVE') ? members.filter(m => team.has(m.user_id)) : members;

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
  const listed = isPhone && stage ? boardTasks.filter(task => stageOf(stages, task).id === stage) : boardTasks;
  const View = layout === 'BOARD' && !isPhone ? TaskBoard : TaskList;

  const firstTask = {
    title: 'No tasks yet',
    description: 'Give one person one job and a date. Ask for a photo when it is done.',
    action: <button type="button" onClick={() => handleOpenCreateModal()} className="ws-btn-secondary"><Plus className="h-4 w-4" /> New task</button>,
  };

  return (
    <div className="w-full px-4 sm:px-6 lg:px-8 py-4 sm:py-6">
      
        <div className="space-y-5 sm:space-y-6">
          <PageHeader
            title="My work"
            description="What to do, in order of what is due first."
            more={canCreateTask && (
              <MoreMenu items={[
                { label: 'Repeating tasks', icon: Repeat, onClick: () => setShowRepeats(true) },
                { label: 'Checklists', icon: ListChecks, onClick: () => setShowChecklists(true) },
                mayAll('WORK_SETUP') && { label: 'Prices, steps and details', icon: SlidersHorizontal, onClick: () => navigate('/work-setup') },
              ]} />
            )}
            actions={
              <>
                {seesOthers && (
                  <Segmented label="Whose tasks" value={activeScope} onChange={setScope} options={[{ value: 'MINE', label: 'Mine' }, { value: 'ALL', label: leadsDepartment ? 'My team' : 'Everyone' }]} />
                )}
                {!isPhone && (
                  <Segmented label="Layout" value={layout} onChange={chooseLayout} options={[{ value: 'LIST', label: 'List' }, { value: 'BOARD', label: 'Board' }]} />
                )}
                {has('PROJECTS') && projects.length > 0 && (
                  <Filters active={projects.find((p) => p.id === selectedProjectId)?.name} onClear={() => setSelectedProjectId('')}>
                    <FilterField label="Project">
                      <select aria-label="Project" value={selectedProjectId} onChange={(e) => setSelectedProjectId(e.target.value)} className="ws-input">
                        <option value="">All projects</option>
                        {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                      </select>
                    </FilterField>
                  </Filters>
                )}
                {canCreateTask && (
                  <button onClick={() => handleOpenCreateModal()} className="ws-btn-primary shrink-0 max-lg:hidden">
                    <Plus className="w-4 h-4" />
                    <span>New task</span>
                  </button>
                )}
              </>
            }
          />

          {(boardTasks.length > 0 || older > 0) && <Overview
            headline={headline}
            segments={stages.map((s) => ({ key: s.id, label: s.id === 'COMPLETED' && older ? `${s.title} lately` : s.title, bar: s.bar, value: boardTasks.filter(task => stageOf(stages, task) === s).length }))}
            selected={stage}
            onSelect={setStage}
          />}

          <div aria-busy={refreshing} className={`transition-opacity delay-150 ${refreshing ? 'opacity-50' : ''}`}>
            <View tasks={listed} openId={openId} showPerson={showsOthers} decides={decides} moves={moves} onOpen={setOpenId} onMove={handleUpdateStatus} older={older} onOlder={() => setWithOlder(true)} empty={showsOthers && !selectedProjectId && canCreateTask ? firstTask : undefined} />
          </div>
        </div>

      <TaskPanel
        task={editing ? null : openTask}
        onEdit={() => setEditing(true)}
        company={activeCompany}
        onPhoto={(task) => setVerificationTask({ ...task, before: true })}
        onGoal={handleGoal}
        decides={openTask ? Boolean(decides(openTask)) : false}
        moves={openTask ? moves(openTask) : false}
        canEdit={openTask ? rights(openTask).can_edit : false}
        canDelete={openTask ? rights(openTask).can_delete : false}
        canSend={mayAll('CUSTOMERS_SEND') || (may('CUSTOMERS_SEND') && team.has(openTask?.assigned_to))}
        isMine={!isOwner && openTask?.assigned_to === user?.id}
        onStuck={setStuckTask}
        onGoOn={goOn}
        onClose={closeTask}
        onMove={handleUpdateStatus}
        onAddSubtask={handleAddSubtask}
        onToggleSubtask={handleToggleSubtask}
        onDeleteSubtask={handleDeleteSubtask}
        onDelete={handleDeleteTask}
        onChanged={() => reload({ quiet: true })}
      />

      <Modal isOpen={isCreateOpen} onClose={() => setIsCreateOpen(false)} title="New task" variant="sheet">
            <form onSubmit={handleCreateTask} className="space-y-6">
              {suggestion && (
                <div className="flex items-center gap-3">
                  {suggestion.photo_url && <img src={suggestion.photo_url} alt="What it is about" className="h-16 w-20 shrink-0 rounded-lg bg-surface-2 object-cover" />}
                  <p className="min-w-0 text-sm text-fg-2">Suggested by {suggestion.person?.name || suggestion.person?.username || 'a member'}. Check who does it and when.{suggestion.photo_url && ' The photo goes with the task.'}</p>
                </div>
              )}
              <TaskFields value={newTask} onChange={setNewTask} people={assignable} projects={projects} companyId={companyId} />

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

      {editing && openTask && <EditTask companyId={companyId} task={openTask} people={assignable} projects={projects} onClose={() => setEditing(false)} onSaved={() => reload({ quiet: true })} />}

      {showRepeats && <RepeatingTasks companyId={companyId} people={assignable} onClose={() => setShowRepeats(false)} />}

      {showChecklists && <Checklists companyId={companyId} onClose={() => setShowChecklists(false)} />}

      {stuckTask && <StuckSheet task={stuckTask} busy={savingStuck} onSend={setStuck} onClose={() => setStuckTask(null)} />}

      {verificationTask && <SendWork task={verificationTask} before={verificationTask.before} companyId={companyId} onClose={() => setVerificationTask(null)} onSuccess={() => reload()} />}
    </div>
  );
}