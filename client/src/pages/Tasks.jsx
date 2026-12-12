import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useAuth } from '../context/AuthContext';
import { usePermissions } from '../hooks/usePermissions';
import API from '../services/api';
import {
  Plus, Calendar, AlertCircle,
  ChevronUp, ClipboardList, X, Lock, FolderKanban, Trash2
} from 'lucide-react';
import toast from 'react-hot-toast';
import { CardSkeleton } from '../components/SkeletonLoader';
import TaskVerificationModal from '../components/TaskVerificationModal';
import PageHeader from '../components/PageHeader';
import Modal from '../components/Modal';
import { useLocation, useNavigate } from 'react-router-dom';

const COLUMNS = [
  { id: 'TODO', title: 'To Do', colorClass: 'bg-surface-2 text-fg-2', dotClass: 'bg-surface-3' },
  { id: 'IN_PROGRESS', title: 'In Progress', colorClass: 'bg-accent-soft text-accent-text', dotClass: 'bg-accent' },
  { id: 'REVIEW', title: 'Under Review', colorClass: 'bg-warn-soft text-warn', dotClass: 'bg-warn' },
  { id: 'COMPLETED', title: 'Completed', colorClass: 'bg-ok-soft text-ok', dotClass: 'bg-ok' },
];

const PRIORITY_STYLES = {
  CRITICAL: 'bg-bad-soft text-bad border border-bad/30',
  HIGH: 'bg-warn-soft text-warn border border-warn/30',
  MEDIUM: 'bg-accent-soft text-accent-text border border-accent/30',
  LOW: 'bg-surface-2 text-fg-2 border border-line',
};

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
  const { canCreateTask } = usePermissions();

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

  const handleUpdateStatus = async (taskId, newStatus) => {
    const task = tasks.find(t => t.id === taskId);
    const isCompanyAdmin = ['OWNER', 'ADMIN', 'MANAGER'].includes(userRole || '');

    // Intercept employee status update if task requires proof of work
    if (!isCompanyAdmin && (newStatus === 'REVIEW' || newStatus === 'COMPLETED')) {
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
        toast.success(`Task moved to ${newStatus.replace('_', ' ')}`);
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
          const isCompanyAdmin = ['OWNER', 'ADMIN', 'MANAGER'].includes(userRole || '');
          const targetStatus = isCompanyAdmin ? 'COMPLETED' : 'REVIEW';
          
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
    return <CardSkeleton count={4} />;
  }

  const isCompanyAdmin = ['OWNER', 'ADMIN', 'MANAGER'].includes(userRole || '');
  const activeScope = scope || (tasks.some(task => task.assigned_to === user?.id) ? 'MINE' : 'ALL');
  const boardTasks = isCompanyAdmin && activeScope === 'MINE' ? tasks.filter(task => task.assigned_to === user?.id) : tasks;

  // Dropping a card runs the same status change as the menu on the card, so the same rules apply.
  const canDropIn = (columnId) => isCompanyAdmin || columnId !== 'COMPLETED';
  const handleDrop = (columnId) => {
    const task = tasks.find(item => item.id === dragId);
    setDragId(null);
    setOverColumn(null);
    if (task && task.status !== columnId && canDropIn(columnId)) handleUpdateStatus(task.id, columnId);
  };

  return (
    <div className="w-full px-4 sm:px-6 lg:px-8 py-4 sm:py-6">
      
        <div className="space-y-5 sm:space-y-6">
          <PageHeader
            title="My work"
            description="Drag a card to move it, or use the menu on the card."
            actions={
              <>
                {isCompanyAdmin && (
                  <div className="bg-surface-2 p-1 rounded-xl flex items-center gap-1 text-xs font-bold" role="group" aria-label="Whose tasks">
                    {[['MINE', 'Assigned to me'], ['ALL', 'Everyone']].map(([key, label]) => (
                      <button
                        key={key} type="button" aria-pressed={activeScope === key} onClick={() => setScope(key)}
                        className={`px-3 py-1.5 rounded-lg transition ${activeScope === key ? 'bg-surface text-fg shadow-2xs' : 'text-fg-3 hover:text-fg'}`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                )}
                <select
                  aria-label="Project"
                  value={selectedProjectId}
                  onChange={e => setSelectedProjectId(e.target.value)}
                  className="ws-input py-2 text-xs font-bold min-w-0 !w-auto flex-1 basis-0 sm:basis-auto sm:flex-initial sm:!w-52"
                >
                  <option value="">All projects</option>
                  {projects.map(p => (
                    <option key={p.id} value={p.id}>{p.name}</option>
                  ))}
                </select>
                {canCreateTask && (
                  <button onClick={handleOpenCreateModal} className="ws-btn-primary py-2 px-4 text-xs justify-center shrink-0">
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
                  onDragOver={(e) => { if (dragId && canDropIn(col.id)) { e.preventDefault(); setOverColumn(col.id); } }}
                  onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setOverColumn(null); }}
                  onDrop={(e) => { e.preventDefault(); handleDrop(col.id); }}
                  className={`ws-card p-4 space-y-3 bg-surface-2/60 shrink-0 snap-start w-[85vw] xs:w-[75vw] sm:w-[360px] md:w-auto md:shrink ${overColumn === col.id ? '!border-fg' : 'border-line'}`}
                >
                  <div className="flex items-center justify-between pb-2 border-b border-line">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${col.dotClass}`} />
                      <h3 className="text-xs font-extrabold text-fg uppercase tracking-wider truncate">{col.title}</h3>
                    </div>
                    <span className="text-[10px] font-bold bg-surface text-fg-2 px-2 py-0.5 rounded-full shadow-2xs border border-line shrink-0">
                      {colTasks.length}
                    </span>
                  </div>

                  <div className="space-y-3 max-h-[60vh] md:max-h-[calc(100vh-280px)] overflow-y-auto scrollbar-thin pr-1" data-lenis-prevent>
                    {colTasks.length === 0 ? (
                      <div className="py-8 text-center text-fg-3 font-medium text-xs">
                        No tasks in {col.title}
                      </div>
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
                            className={`p-4 rounded-2xl bg-surface border border-line shadow-2xs hover:shadow-md transition space-y-3 cursor-grab active:cursor-grabbing ${dragId === task.id ? 'opacity-40' : ''}`}
                          >
                            <div className="space-y-1.5">
                              <span className={`inline-block text-[10px] font-extrabold uppercase tracking-wider px-2 py-0.5 rounded-full ${PRIORITY_STYLES[String(task.priority).toUpperCase()] || 'bg-surface-2 text-fg-2'}`}>
                                {task.priority}
                              </span>
                              <h4 className="text-[13px] font-extrabold text-fg leading-snug">{task.title}</h4>
                              {task.projects && (
                                <p className="text-[11px] font-semibold text-fg-3 truncate" title={task.projects.name}>{task.projects.name}</p>
                              )}
                            </div>

                            {task.description && (
                              <p className="text-xs text-fg-3 line-clamp-2 font-medium">{task.description}</p>
                            )}

                            {isOverdue && (
                              <div className="flex items-center gap-1.5 text-[10px] font-bold text-bad">
                                <AlertCircle className="w-3 h-3 shrink-0" />
                                <span>Overdue, due {new Date(task.deadline).toLocaleDateString()}</span>
                              </div>
                            )}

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
                                    <div className="space-y-1.5">
                                      <div className="text-[10px] font-bold text-fg-3 flex items-center justify-between">
                                        <div className="flex items-center gap-1">
                                          <ClipboardList className="w-3 h-3 text-fg-3 shrink-0" />
                                          <span>{completedCount} / {totalCount} subtasks</span>
                                        </div>
                                        <span>{progress}%</span>
                                      </div>
                                      <div className="w-full h-1.5 bg-surface-2 rounded-full overflow-hidden">
                                        <div
                                          className="h-full bg-accent transition-all duration-500 ease-out"
                                          style={{ width: `${progress}%` }}
                                        />
                                      </div>
                                    </div>
                                  )}

                                  {/* Subtask rows */}
                                  <div className="space-y-1">
                                    {allSubs.map(subtask => (
                                      <div key={subtask.id} className="flex items-center justify-between gap-2 text-[10px] text-fg-2 group">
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
                            <div className="flex items-center justify-between gap-2 pt-2 border-t border-line text-[11px]">
                              <div className="flex items-center gap-1.5 min-w-0">
                                <div className="w-5 h-5 rounded-full bg-inverse text-inverse-fg font-bold text-[9px] flex items-center justify-center shrink-0">
                                  {task.assignee?.name?.charAt(0) || '–'}
                                </div>
                                <span className="text-fg-2 font-bold truncate text-[10px]">{task.assignee?.name || 'Unassigned'}</span>
                              </div>

                              <select
                                aria-label={`Status of ${task.title}`}
                                value={task.status}
                                onChange={e => handleUpdateStatus(task.id, e.target.value)}
                                className="text-[10px] font-extrabold bg-surface-2 border border-line rounded-lg px-2 py-1 cursor-pointer shrink-0 max-w-[110px]"
                              >
                                {COLUMNS.map(c => {
                                  const isCompanyAdmin = ['OWNER', 'ADMIN', 'MANAGER'].includes(userRole || '');
                                  if (!isCompanyAdmin && c.id === 'COMPLETED') return null;
                                  return <option key={c.id} value={c.id}>{c.title}</option>;
                                })}
                              </select>
                            </div>

                            {/* Add Subtask + Delete buttons */}
                            <div className="flex items-center gap-2">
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
                                className="inline-flex items-center gap-1 rounded-lg py-1.5 pr-2 text-[11px] font-bold text-fg-3 hover:text-accent-text transition"
                              >
                                <Plus className="w-3.5 h-3.5" />
                                Add subtask
                              </button>

                              {['OWNER', 'ADMIN', 'MANAGER'].includes(userRole || '') && (
                                <button
                                  type="button"
                                  onClick={() => handleDeleteTask(task.id)}
                                  className="ml-auto inline-flex items-center justify-center rounded-lg p-2 text-fg-3 hover:text-bad hover:bg-bad-soft transition"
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

          <p className="md:hidden text-center text-[10px] font-bold text-fg-3 -mt-2">
            Swipe sideways to see more columns →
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
                    className="w-full h-9 px-3 text-xs bg-surface border border-line rounded-lg shadow-sm transition-colors focus:border-fg focus:outline-none focus:ring-1 focus:ring-fg font-medium text-fg"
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
                    className="w-full h-9 px-3 text-xs bg-surface border border-line rounded-lg shadow-sm placeholder:text-fg-3 transition-colors focus:border-fg focus:outline-none focus:ring-1 focus:ring-fg font-medium text-fg"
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
                    className="w-full p-3 text-xs bg-surface border border-line rounded-lg shadow-sm placeholder:text-fg-3 resize-none transition-colors focus:border-fg focus:outline-none focus:ring-1 focus:ring-fg text-fg"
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
                    className="w-full h-9 px-2.5 text-xs bg-surface border border-line rounded-lg shadow-sm transition-colors focus:border-fg focus:outline-none focus:ring-1 focus:ring-fg text-fg"
                    required
                  >
                    <option value="" disabled>Select...</option>
                    {members.map(m => {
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
                    className="w-full h-9 px-2.5 text-xs bg-surface border border-line rounded-lg shadow-sm transition-colors focus:border-fg focus:outline-none focus:ring-1 focus:ring-fg text-fg"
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
                    className="w-full h-9 px-2.5 text-xs bg-surface border border-line rounded-lg shadow-sm transition-colors focus:border-fg focus:outline-none focus:ring-1 focus:ring-fg text-fg"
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
                        className="w-4 h-4 rounded border-line-strong text-fg focus:ring-fg focus:ring-offset-0 transition"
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
                  className="h-9 px-4 rounded-lg text-xs font-medium text-fg-2 hover:text-fg hover:bg-surface-2 transition-colors w-full sm:w-auto"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="ws-btn-primary text-xs w-full sm:w-auto justify-center disabled:opacity-50"
                >
                  {submitting ? 'Creating…' : 'Create task'}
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