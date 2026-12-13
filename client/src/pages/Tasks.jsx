import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useAuth } from '../context/AuthContext';
import { usePermissions } from '../hooks/usePermissions';
import API from '../services/api';
import {
  Plus, X, Lock, Trash2
} from 'lucide-react';
import toast from 'react-hot-toast';
import { PageSkeleton } from '../components/SkeletonLoader';
import TaskVerificationModal from '../components/TaskVerificationModal';
import PageHeader from '../components/PageHeader';
import Segmented from '../components/ui/Segmented';
import Avatar from '../components/ui/Avatar';
import Modal from '../components/Modal';
import { useLocation, useNavigate } from 'react-router-dom';
import { Spinner } from '../components/Brand';
import useMyTeam from '../hooks/useMyTeam';

// The same four stage names are used on Home and Reports.
const COLUMNS = [
  { id: 'TODO', title: 'To do', bar: 'bg-fg-3', empty: 'Tasks not started yet.' },
  { id: 'IN_PROGRESS', title: 'In progress', bar: 'bg-fg-2', empty: 'Drag a task here when you start it.' },
  { id: 'REVIEW', title: 'In review', bar: 'bg-warn', empty: 'Finished work waiting for a manager.' },
  { id: 'COMPLETED', title: 'Done', bar: 'bg-ok', empty: 'Approved work ends up here.' },
];

const PRIORITIES = {
  CRITICAL: { label: 'Critical', dot: 'bg-bad' },
  HIGH: { label: 'High', dot: 'bg-warn' },
  MEDIUM: { label: 'Medium', dot: 'bg-fg-2' },
  LOW: { label: 'Low', dot: 'bg-fg-3' },
};

const shortDate = (value) => new Date(`${String(value).slice(0, 10)}T00:00:00`).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });

const TASK_PERMISSION_OPTIONS = [
  { key: 'can_create_subtasks', label: 'Assignee can create subtasks' },
  { key: 'can_edit_task', label: 'Assignee can edit task details' },
  { key: 'can_reassign_task', label: 'Assignee can reassign task' },
  { key: 'can_mark_complete', label: 'Assignee can mark task completed' },
  { key: 'can_invite_collaborators', label: 'Assignee can invite collaborators' },
  { key: 'requires_proof_of_work', label: 'Require photo proof of work from assignee (< 5MB)' },
];

const EMPTY_TASK = {
  projectId: '',
  title: '',
  description: '',
  priority: 'MEDIUM',
  deadline: '',
  assignedTo: '',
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

export default function Tasks() {
  const { activeCompany, user, userRole } = useAuth();
  const { canCreateTask, leadsDepartment } = usePermissions();
  const team = useMyTeam();

  const [tasks, setTasks] = useState([]);
  const [projects, setProjects] = useState([]);
  const [members, setMembers] = useState([]);
  const [loading, setLoading] = useState(true);

  // Filter state
  const [selectedProjectId, setSelectedProjectId] = useState('');

  // Modal State
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [newTask, setNewTask] = useState(EMPTY_TASK);
  const [submitting, setSubmitting] = useState(false);

  // Board view: whose tasks, and which card is being dragged. Employees only ever receive their own tasks.
  const [scope, setScope] = useState(null); // 'MINE' | 'ALL'; null picks for you
  const [dragId, setDragId] = useState(null);
  const [overColumn, setOverColumn] = useState(null);
  const location = useLocation();
  const navigate = useNavigate();

  // Subtask Inline State
  const [activeSubtaskTaskId, setActiveSubtaskTaskId] = useState(null);
  const [subtaskInputText, setSubtaskInputText] = useState('');
  const isSubmittingInlineRef = useRef(false);

  const fetchData = useCallback(async () => {
    if (!activeCompany) return;
    try {
      const [tasksRes, projRes, compRes] = await Promise.all([
        API.get(`/companies/${activeCompany.id}/tasks${selectedProjectId ? `?projectId=${selectedProjectId}` : ''}`),
        API.get(`/companies/${activeCompany.id}/projects`),
        API.get(`/companies/${activeCompany.id}`),
      ]);

      if (tasksRes.data.success) setTasks(tasksRes.data.tasks || []);
      if (projRes.data.success) setProjects(projRes.data.projects || []);
      if (compRes.data.success) setMembers(compRes.data.company?.company_members || []);
    } catch (err) {
      console.error('Error loading tasks page:', err);
      toast.error('Failed to load tasks.');
    } finally {
      setLoading(false);
    }
  }, [activeCompany, selectedProjectId]);

  useEffect(() => {
    setLoading(true);
    fetchData();
  }, [fetchData]);

  const handleOpenCreateModal = () => {
    if (projects.length === 0) {
      toast.error('A company project must exist before creating any tasks. Please create a project first.');
      return;
    }
    setNewTask({
      ...EMPTY_TASK,
      projectId: selectedProjectId || projects[0]?.id || '',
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

    setSubmitting(true);
    try {
      const res = await API.post(`/companies/${activeCompany.id}/tasks`, newTask);
      if (res.data.success) {
        toast.success('Task created');
        setIsCreateOpen(false);
        setNewTask(EMPTY_TASK);
        fetchData();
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
        setTasks(prev => prev.map(t => {
          if (t.id === taskId) {
            const updatedSubtasks = newStatus === 'COMPLETED'
              ? (t.subtasks || []).map(s => ({ ...s, status: 'COMPLETED' }))
              : t.subtasks;
            return { ...t, status: newStatus, subtasks: updatedSubtasks };
          }
          return t;
        }));
        toast.success(`Task moved to ${COLUMNS.find((col) => col.id === newStatus)?.title || newStatus}`);
      }
    } catch (err) {
      if (err.response?.data?.requiresProof && task) {
        setVerificationTask(task);
      } else {
        toast.error(err.response?.data?.message || 'Permission denied: Cannot update task status.');
      }
    }
  };

  const submitInlineSubtask = async (taskId, titleVal) => {
    const title = titleVal?.trim();
    if (!title) {
      setActiveSubtaskTaskId(null);
      setSubtaskInputText('');
      return;
    }
    if (isSubmittingInlineRef.current) return;
    isSubmittingInlineRef.current = true;

    try {
      setSubtaskInputText('');
      setActiveSubtaskTaskId(null);

      const res = await API.post(`/companies/${activeCompany.id}/tasks/${taskId}/subtasks`, {
        title,
      });

      if (res.data.success) {
        toast.success('Subtask added');
        fetchData();
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to create subtask.');
    } finally {
      isSubmittingInlineRef.current = false;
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
      toast.error(err.response?.data?.message || 'Failed to update subtask.');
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
        fetchData();
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to delete subtask.');
    }
  };

  const handleDeleteTask = async (taskId) => {
    try {
      const res = await API.delete(`/companies/${activeCompany.id}/tasks/${taskId}`);
      if (res.data.success) {
        setTasks(prev => prev.filter(task => task.id !== taskId));
        toast.success('Task deleted.');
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

  if (loading) {
    return <PageSkeleton shape="board" />;
  }

  const seesOthers = isCompanyAdmin || leadsDepartment;
  const activeScope = scope || (tasks.some(task => task.assigned_to === user?.id) ? 'MINE' : 'ALL');
  const boardTasks = seesOthers && activeScope === 'MINE' ? tasks.filter(task => task.assigned_to === user?.id) : tasks;
  const assignable = leadsDepartment ? members.filter(m => team.has(m.user_id)) : members;

  // Dropping a card runs the same status change as the menu on the card, so the same rules apply.
  const canDropIn = (columnId, task) => decides(task) || columnId !== 'COMPLETED';
  const handleDrop = (columnId) => {
    const task = tasks.find(item => item.id === dragId);
    setDragId(null);
    setOverColumn(null);
    if (task && task.status !== columnId && canDropIn(columnId, task)) handleUpdateStatus(task.id, columnId);
  };

  return (
    <div className="w-full px-4 sm:px-6 lg:px-8 py-4 sm:py-6">
      
        <div className="space-y-5 sm:space-y-6">
          <PageHeader
            title="My work"
            description="Drag a card to move it, or use the menu on the card."
            actions={
              <>
                {seesOthers && (
                  <Segmented label="Whose tasks" value={activeScope} onChange={setScope} options={[{ value: 'MINE', label: 'Assigned to me' }, { value: 'ALL', label: leadsDepartment ? 'My team' : 'Everyone' }]} />
                )}
                <select
                  aria-label="Project"
                  value={selectedProjectId}
                  onChange={e => setSelectedProjectId(e.target.value)}
                  className="ws-input min-w-0 !w-auto flex-1 basis-0 sm:flex-initial sm:basis-auto sm:!w-52"
                >
                  <option value="">All projects</option>
                  {projects.map(p => (
                    <option key={p.id} value={p.id}>{p.name}</option>
                  ))}
                </select>
                {canCreateTask && (
                  <button onClick={handleOpenCreateModal} className="ws-btn-primary shrink-0">
                    <Plus className="w-4 h-4" />
                    <span>New task</span>
                  </button>
                )}
              </>
            }
          />

          {/* Kanban Board Columns */}
          <div className="flex md:grid md:grid-cols-2 xl:grid-cols-4 gap-4 overflow-x-auto md:overflow-visible snap-x snap-mandatory -mx-3 px-3 md:mx-0 md:px-0 pb-2 md:pb-0 scrollbar-thin" data-lenis-prevent>
            {COLUMNS.map(col => {
              const colTasks = boardTasks.filter(t => t.status === col.id);

              return (
                <div
                  key={col.id}
                  onDragOver={(e) => { if (dragId && canDropIn(col.id, tasks.find(t => t.id === dragId))) { e.preventDefault(); setOverColumn(col.id); } }}
                  onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setOverColumn(null); }}
                  onDrop={(e) => { e.preventDefault(); handleDrop(col.id); }}
                  className={`w-[85vw] shrink-0 snap-start rounded-xl border p-2 transition-colors sm:w-[320px] md:w-auto md:shrink ${overColumn === col.id ? 'border-accent bg-accent-soft' : 'border-transparent'}`}
                >
                  <div className="mb-2 px-1">
                    <div className={`h-0.5 w-full ${col.bar}`} />
                    <div className="mt-2.5 flex items-center justify-between">
                      <h3 className="text-[13px] font-semibold text-fg">{col.title}</h3>
                      <span className="font-mono text-xs text-fg-3">{colTasks.length}</span>
                    </div>
                  </div>

                  <div className="ws-stagger max-h-[60vh] space-y-2 overflow-y-auto scrollbar-thin md:max-h-[calc(100vh-280px)]" data-lenis-prevent>
                    {colTasks.length === 0 ? (
                      <p className="rounded-lg border border-dashed border-line-strong px-3 py-6 text-center text-xs text-fg-3">{col.empty}</p>
                    ) : (
                      colTasks.map(task => {
                        // Compared by calendar day: a task due today is not overdue yet.
                        const isOverdue = task.deadline && String(task.deadline).slice(0, 10) < new Date().toLocaleDateString('en-CA') && task.status !== 'COMPLETED';

                        return (
                          <div
                            key={task.id}
                            draggable
                            onDragStart={(e) => { e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', task.id); setDragId(task.id); }}
                            onDragEnd={() => { setDragId(null); setOverColumn(null); }}
                            className={`group/card animate-pop-in cursor-grab space-y-3 rounded-[10px] border border-line bg-surface p-3.5 transition-colors hover:border-line-strong active:cursor-grabbing ${dragId === task.id ? 'opacity-40' : ''}`}
                          >
                            <div>
                              <h4 className="text-[13px] font-medium leading-snug text-fg">{task.title}</h4>
                              {task.projects && (
                                <p className="mt-0.5 truncate text-xs text-fg-3" title={task.projects.name}>{task.projects.name}</p>
                              )}
                            </div>

                            {task.description && (
                              <p className="line-clamp-2 text-xs text-fg-3">{task.description}</p>
                            )}

                            <div className="flex items-center justify-between gap-2 text-xs">
                              <span className="flex items-center gap-1.5 text-fg-2">
                                <span className={`h-2 w-2 rounded-[2px] ${(PRIORITIES[String(task.priority).toUpperCase()] || PRIORITIES.MEDIUM).dot}`} />
                                {(PRIORITIES[String(task.priority).toUpperCase()] || PRIORITIES.MEDIUM).label}
                              </span>
                              {task.deadline && (
                                <span className={isOverdue ? 'font-medium text-bad' : 'text-fg-3'}>
                                  {isOverdue ? 'Overdue, ' : 'Due '}{shortDate(task.deadline)}
                                </span>
                              )}
                            </div>

                            {/* ── Subtask list (progress + rows + inline new-row) ── */}
                            {(() => {
                              const allSubs = task.subtasks || [];
                              const isAdding = activeSubtaskTaskId === task.id;
                              const completedCount = allSubs.filter(s => s.status === 'COMPLETED').length;
                              const totalCount = allSubs.length;
                              const progress = totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0;
                              const showSection = totalCount > 0 || isAdding;

                              return showSection ? (
                                <div className="space-y-2">
                                  {/* Progress bar */}
                                  {totalCount > 0 && (
                                    <div className="flex items-center gap-2 text-[11px] text-fg-3">
                                      <div className="h-1 flex-1 overflow-hidden rounded-[2px] bg-surface-3">
                                        <div className="h-full bg-fg-2 transition-[width] duration-500 ease-ws" style={{ width: `${progress}%` }} />
                                      </div>
                                      <span className="whitespace-nowrap">{completedCount}/{totalCount} subtasks</span>
                                    </div>
                                  )}

                                  {/* Subtask rows */}
                                  <div className="space-y-1">
                                    {allSubs.map(subtask => (
                                      <div key={subtask.id} className="group flex items-center justify-between gap-2 text-xs text-fg-2">
                                        <label className="flex items-center gap-2 min-w-0 cursor-pointer">
                                          <input
                                            type="checkbox"
                                            checked={subtask.status === 'COMPLETED'}
                                            onChange={() => handleToggleSubtask(subtask.id, subtask.status)}
                                            className="w-3.5 h-3.5 accent-accent rounded shrink-0"
                                          />
                                          <span className={`truncate ${subtask.status === 'COMPLETED' ? 'line-through text-fg-3' : ''}`}>
                                            {subtask.title}
                                          </span>
                                        </label>
                                        <button
                                          type="button"
                                          onClick={() => handleDeleteSubtask(subtask.id)}
                                          className="opacity-0 group-hover:opacity-100 text-fg-3 hover:text-bad transition shrink-0"
                                          aria-label={`Delete ${subtask.title}`}
                                        >
                                          <X className="w-3.5 h-3.5" />
                                        </button>
                                      </div>
                                    ))}

                                    {/* Inline new-subtask row — appears as a list item */}
                                    {isAdding && (
                                      <div className="flex items-center gap-2 animate-slide-down">
                                        <input
                                          type="checkbox"
                                          disabled
                                          className="w-3.5 h-3.5 rounded shrink-0 opacity-40"
                                        />
                                        <input
                                          type="text"
                                          placeholder="Subtask title…"
                                          value={subtaskInputText}
                                          onChange={(e) => setSubtaskInputText(e.target.value)}
                                          onKeyDown={(e) => {
                                            if (e.key === 'Enter') {
                                              e.preventDefault();
                                              submitInlineSubtask(task.id, subtaskInputText);
                                            }
                                            if (e.key === 'Escape') {
                                              setActiveSubtaskTaskId(null);
                                              setSubtaskInputText('');
                                            }
                                          }}
                                          onBlur={() => submitInlineSubtask(task.id, subtaskInputText)}
                                          autoFocus
                                          className="flex-1 text-[10px] px-1.5 py-0.5 bg-transparent border-b border-accent outline-none font-semibold text-fg placeholder:text-fg-3 min-w-0"
                                        />
                                      </div>
                                    )}
                                  </div>
                                </div>
                              ) : null;
                            })()}

                            {/* Assignee + status row */}
                            <div className="flex items-center justify-between gap-2 border-t border-line pt-2.5">
                              <div className="flex min-w-0 items-center gap-1.5">
                                <Avatar name={task.assignee?.name || 'Unassigned'} src={task.assignee?.avatar_url} size="xs" />
                                <span className="truncate text-xs text-fg-2">{task.assignee?.name || 'Unassigned'}</span>
                              </div>

                              <select
                                aria-label={`Status of ${task.title}`}
                                value={task.status}
                                onChange={e => handleUpdateStatus(task.id, e.target.value)}
                                className="max-w-[118px] shrink-0 cursor-pointer rounded-md border border-line bg-surface-2 px-2 py-1 text-[11px] font-medium text-fg-2"
                              >
                                {COLUMNS.map(c => {
                                  if (!decides(task) && c.id === 'COMPLETED' && task.status !== 'COMPLETED') return null;
                                  return <option key={c.id} value={c.id}>{c.title}</option>;
                                })}
                              </select>
                            </div>

                            {/* Add Subtask + Delete buttons */}
                            <div className="-mb-1 flex items-center gap-2 md:max-h-0 md:overflow-hidden md:opacity-0 md:transition-all md:duration-200 md:group-focus-within/card:max-h-10 md:group-focus-within/card:opacity-100 md:group-hover/card:max-h-10 md:group-hover/card:opacity-100">
                              <button
                                type="button"
                                onClick={() => {
                                  if (activeSubtaskTaskId === task.id) {
                                    setActiveSubtaskTaskId(null);
                                    setSubtaskInputText('');
                                  } else {
                                    setActiveSubtaskTaskId(task.id);
                                    setSubtaskInputText('');
                                  }
                                }}
                                className="inline-flex items-center gap-1 rounded-md py-1 pr-2 text-xs text-fg-3 transition-colors hover:text-accent-text"
                              >
                                <Plus className="w-3.5 h-3.5" />
                                Add subtask
                              </button>

                              {(isCompanyAdmin || (leadsDepartment && task.created_by === user?.id)) && (
                                <button
                                  type="button"
                                  onClick={() => handleDeleteTask(task.id)}
                                  className="ml-auto inline-flex items-center justify-center rounded-md p-1.5 text-fg-3 transition-colors hover:bg-bad-soft hover:text-bad"
                                  aria-label={`Delete task ${task.title}`}
                                  title="Delete task"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          <p className="-mt-2 text-center text-xs text-fg-3 md:hidden">
            Swipe sideways to see more columns
          </p>
        </div>




      <Modal isOpen={isCreateOpen} onClose={() => setIsCreateOpen(false)} title="New task" variant="sheet">
            <form onSubmit={handleCreateTask} className="space-y-6">
              {/* --- Section 1: Task Details --- */}
              <div className="space-y-4">
                {/* Project Selection */}
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-fg-2 flex items-center justify-between">
                    <span>Project</span>
                    <span className="text-[10px] text-bad font-normal">Required</span>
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

                {/* Task Title */}
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-fg-2 flex items-center justify-between">
                    <span>Task Title</span>
                    <span className="text-[10px] text-bad font-normal">Required</span>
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

                {/* Description */}
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-fg-2">Description</label>
                  <textarea
                    rows={3}
                    value={newTask.description}
                    onChange={e => setNewTask({ ...newTask, description: e.target.value })}
                    placeholder="Provide detailed instructions..."
                    className="ws-input resize-none"
                  />
                </div>
              </div>

              <hr className="border-line" />

              {/* --- Section 2: Assignment & Schedule --- */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {/* Assignee */}
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-fg-2">Assignee *</label>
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

                {/* Priority */}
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

                {/* Deadline */}
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-fg-2">Due Date</label>
                  <input
                    type="date"
                    value={newTask.deadline}
                    onChange={e => setNewTask({ ...newTask, deadline: e.target.value })}
                    className="ws-input"
                  />
                </div>
              </div>

              {/* --- Section 3: Task Permission Options --- */}
              <div className="border border-line rounded-xl overflow-hidden bg-surface-2/50">
                <div className="px-3.5 py-2.5 bg-surface-2/60 border-b border-line flex items-center gap-2">
                  <Lock className="w-3.5 h-3.5 text-fg-2 shrink-0" />
                  <span className="text-xs font-semibold text-fg">Task Permissions</span>
                </div>

                <div className="p-3.5 grid grid-cols-1 sm:grid-cols-2 gap-3">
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
              </div>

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

      {/* Proof of Work Modal */}
      <TaskVerificationModal
        isOpen={!!verificationTask}
        onClose={() => setVerificationTask(null)}
        task={verificationTask}
        activeCompanyId={activeCompany?.id}
        onSuccess={(updatedTask) => {
          setTasks(prev => prev.map(t => t.id === updatedTask.id ? { ...t, ...updatedTask } : t));
          fetchData();
        }}
      />
    </div>
  );
}