import React, { useState, useEffect, useCallback, memo } from 'react';
import { useAuth } from '../context/AuthContext';
import { usePermissions } from '../hooks/usePermissions';
import API from '../services/api';
import {
  CheckSquare, User, Plus, Flag, Calendar, AlertCircle,
  ChevronDown, ChevronUp, Check, ClipboardList, Zap, X,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { CardSkeleton } from '../components/SkeletonLoader';
import Modal from '../components/Modal';

const COLUMNS = [
  { id: 'TODO',        title: 'To Do',        colorClass: 'bg-slate-100 text-slate-600',     dotClass: 'bg-slate-400'   },
  { id: 'IN_PROGRESS', title: 'In Progress',  colorClass: 'bg-blue-100 text-blue-700',       dotClass: 'bg-blue-500'    },
  { id: 'REVIEW',      title: 'Under Review', colorClass: 'bg-amber-100 text-amber-700',     dotClass: 'bg-amber-500'   },
  { id: 'COMPLETED',   title: 'Completed',    colorClass: 'bg-emerald-100 text-emerald-700', dotClass: 'bg-emerald-500' },
];

const PRIORITY_STYLES = {
  CRITICAL: 'bg-red-100 text-red-700 border border-red-200',
  HIGH:     'bg-amber-100 text-amber-700 border border-amber-200',
  MEDIUM:   'bg-blue-100 text-blue-700 border border-blue-200',
  LOW:      'bg-slate-100 text-slate-600 border border-slate-200',
};

const TASK_TEMPLATES = [
  {
    name: '🚀 Frontend Feature',
    description: 'Implement a new UI feature with tests and responsiveness checks.',
    priority: 'HIGH',
    checklists: [
      { id: '1', text: 'Create component scaffold', done: false },
      { id: '2', text: 'Add responsive styles', done: false },
      { id: '3', text: 'Write unit tests', done: false },
      { id: '4', text: 'Code review & PR', done: false },
    ],
  },
  {
    name: '🔧 Backend API Endpoint',
    description: 'Design, implement, and test a new REST API endpoint.',
    priority: 'HIGH',
    checklists: [
      { id: '1', text: 'Define request/response schema', done: false },
      { id: '2', text: 'Implement controller logic', done: false },
      { id: '3', text: 'Add input validation', done: false },
      { id: '4', text: 'Write integration tests', done: false },
      { id: '5', text: 'Update API documentation', done: false },
    ],
  },
  {
    name: '🐛 Bug Investigation',
    description: 'Identify, reproduce, and fix a reported bug.',
    priority: 'CRITICAL',
    checklists: [
      { id: '1', text: 'Reproduce the bug locally', done: false },
      { id: '2', text: 'Identify root cause', done: false },
      { id: '3', text: 'Implement fix', done: false },
      { id: '4', text: 'Add regression test', done: false },
      { id: '5', text: 'Deploy and verify', done: false },
    ],
  },
  {
    name: '🎨 Design System Review',
    description: 'Audit and update component design tokens, spacing, and accessibility.',
    priority: 'MEDIUM',
    checklists: [
      { id: '1', text: 'Audit existing components', done: false },
      { id: '2', text: 'Identify inconsistencies', done: false },
      { id: '3', text: 'Update design tokens', done: false },
      { id: '4', text: 'Apply and verify in app', done: false },
    ],
  },
];

const EMPTY_TASK = {
  title: '', description: '', priority: 'MEDIUM', deadline: '', assignedTo: '', checklists: []
};

// ── TaskCard ──────────────────────────────────────────────
const TaskCard = memo(({ task, userId, onUpdateStatus, onClickTask }) => {
  const isMyTask = task.assigned_to === userId;
  const checklists = Array.isArray(task.checklists) ? task.checklists : [];
  const doneCount = checklists.filter(c => c.done).length;
  const pct = checklists.length > 0 ? Math.round((doneCount / checklists.length) * 100) : null;

  return (
    <div
      className={`p-3.5 rounded-2xl bg-slate-50/80 border transition-all hover:shadow-sm hover:bg-white cursor-pointer ${
        isMyTask ? 'border-[#a3e635]/60 hover:border-[#a3e635]' : 'border-slate-200/80 hover:border-slate-300'
      }`}
      onClick={() => onClickTask(task)}
    >
      {/* Priority + Mine badge */}
      <div className="flex items-center justify-between mb-2">
        <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full inline-flex items-center gap-1 ${PRIORITY_STYLES[task.priority] || PRIORITY_STYLES.MEDIUM}`}>
          <Flag className="w-2.5 h-2.5" />
          {task.priority}
        </span>
        {isMyTask && (
          <span className="text-[9px] bg-[#a3e635]/20 text-[#3f6212] font-bold px-2 py-0.5 rounded-full">Mine</span>
        )}
      </div>

      {/* Title */}
      <h4 className="font-extrabold text-slate-900 text-xs leading-snug line-clamp-2 mb-1">{task.title}</h4>

      {/* Description */}
      {task.description && (
        <p className="text-[11px] text-slate-500 line-clamp-2 mb-2">{task.description}</p>
      )}

      {/* Checklist Progress */}
      {pct !== null && (
        <div className="mb-2 space-y-1">
          <div className="flex items-center justify-between text-[10px] text-slate-500">
            <span className="flex items-center gap-1 font-semibold"><ClipboardList className="w-3 h-3" /> Subtasks</span>
            <span className="font-extrabold text-slate-800">{doneCount}/{checklists.length}</span>
          </div>
          <div className="w-full h-1.5 bg-slate-200 rounded-full overflow-hidden">
            <div
              className="h-full rounded-full transition-all duration-300 bg-[#a3e635]"
              style={{ width: `${pct}%` }}
            />
          </div>
        </div>
      )}

      {/* Deadline */}
      {task.deadline && (
        <div className="flex items-center gap-1 mb-2.5">
          <Calendar className="w-3 h-3 text-slate-400" />
          <span className="text-[10px] text-slate-400 font-mono">
            {new Date(task.deadline).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
          </span>
        </div>
      )}

      {/* Footer */}
      <div className="flex items-center justify-between pt-2 border-t border-slate-200/60" onClick={e => e.stopPropagation()}>
        <div className="flex items-center gap-1.5">
          <div className="w-5 h-5 rounded-full bg-slate-900 text-white font-bold text-[9px] flex items-center justify-center overflow-hidden shrink-0">
            {task.assignee?.avatar_url ? (
              <img src={task.assignee.avatar_url} alt="" className="w-full h-full object-cover" />
            ) : (
              task.assignee?.name?.charAt(0)?.toUpperCase() || '?'
            )}
          </div>
          <span className="text-[10px] text-slate-600 font-semibold truncate max-w-[72px]">
            {task.assignee?.name || 'Unassigned'}
          </span>
        </div>

        <select
          value={task.status}
          onChange={e => onUpdateStatus(task.id, e.target.value)}
          className="bg-white text-slate-700 border border-slate-200 text-[10px] font-bold rounded-lg px-1.5 py-0.5 outline-none cursor-pointer hover:border-slate-300 transition max-w-[92px]"
        >
          <option value="TODO">To Do</option>
          <option value="IN_PROGRESS">In Progress</option>
          <option value="REVIEW">Review</option>
          <option value="COMPLETED">Done</option>
        </select>
      </div>
    </div>
  );
});

TaskCard.displayName = 'TaskCard';

// ── TaskDetail Modal ──────────────────────────────────────
function TaskDetailModal({ task, onClose, onUpdate }) {
  const { activeCompany } = useAuth();
  const [checklists, setChecklists] = useState(
    Array.isArray(task?.checklists) ? task.checklists : []
  );
  const [newItem, setNewItem] = useState('');
  const [saving, setSaving] = useState(false);

  const doneCount = checklists.filter(c => c.done).length;
  const pct = checklists.length > 0 ? Math.round((doneCount / checklists.length) * 100) : 0;

  const toggleItem = async (id) => {
    const updated = checklists.map(c => c.id === id ? { ...c, done: !c.done } : c);
    setChecklists(updated);
    setSaving(true);
    try {
      await API.patch(`/companies/${activeCompany.id}/tasks/${task.id}/status`, { checklists: updated });
      onUpdate(task.id, updated);
    } catch (err) {
      toast.error('Failed to save checklist.');
    } finally {
      setSaving(false);
    }
  };

  const addItem = async () => {
    if (!newItem.trim()) return;
    const item = { id: Date.now().toString(), text: newItem.trim(), done: false };
    const updated = [...checklists, item];
    setChecklists(updated);
    setNewItem('');
    setSaving(true);
    try {
      await API.patch(`/companies/${activeCompany.id}/tasks/${task.id}/status`, { checklists: updated });
      onUpdate(task.id, updated);
    } catch (err) {
      toast.error('Failed to save checklist.');
    } finally {
      setSaving(false);
    }
  };

  const removeItem = async (id) => {
    const updated = checklists.filter(c => c.id !== id);
    setChecklists(updated);
    setSaving(true);
    try {
      await API.patch(`/companies/${activeCompany.id}/tasks/${task.id}/status`, { checklists: updated });
      onUpdate(task.id, updated);
    } catch (err) {
      toast.error('Failed to save checklist.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal isOpen={!!task} onClose={onClose} title={task?.title || 'Task Details'}>
      <div className="space-y-4 text-xs">
        {/* Meta */}
        <div className="flex items-center gap-2 flex-wrap">
          <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full inline-flex items-center gap-1 ${PRIORITY_STYLES[task?.priority] || PRIORITY_STYLES.MEDIUM}`}>
            <Flag className="w-2.5 h-2.5" /> {task?.priority}
          </span>
          {task?.deadline && (
            <span className="text-[10px] text-slate-500 font-mono flex items-center gap-1">
              <Calendar className="w-3 h-3" /> {new Date(task.deadline).toLocaleDateString()}
            </span>
          )}
        </div>

        {task?.description && (
          <p className="text-slate-600 leading-relaxed">{task.description}</p>
        )}

        {/* Checklist Section */}
        <div className="space-y-2 pt-2 border-t border-slate-100">
          <div className="flex items-center justify-between">
            <h4 className="font-extrabold text-slate-900 flex items-center gap-1.5">
              <ClipboardList className="w-4 h-4 text-[#3f6212]" /> Subtasks & Checklist
            </h4>
            {saving && <span className="text-[10px] text-slate-400 animate-pulse">Saving…</span>}
          </div>

          {/* Progress Bar */}
          {checklists.length > 0 && (
            <div className="space-y-1">
              <div className="flex justify-between text-[10px] text-slate-500 font-semibold">
                <span>{doneCount}/{checklists.length} completed</span>
                <span className="font-extrabold text-slate-900">{pct}%</span>
              </div>
              <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                <div
                  className="h-full rounded-full bg-[#a3e635] transition-all duration-300"
                  style={{ width: `${pct}%` }}
                />
              </div>
            </div>
          )}

          {/* Checklist Items */}
          <div className="space-y-1.5 max-h-48 overflow-y-auto scrollbar-thin">
            {checklists.map(item => (
              <div key={item.id} className="flex items-center gap-2 group">
                <button
                  onClick={() => toggleItem(item.id)}
                  className={`w-4 h-4 rounded border-2 flex items-center justify-center shrink-0 transition ${
                    item.done ? 'bg-[#a3e635] border-[#65a30d]' : 'border-slate-300 hover:border-slate-500'
                  }`}
                >
                  {item.done && <Check className="w-2.5 h-2.5 text-slate-900" strokeWidth={3} />}
                </button>
                <span className={`flex-1 text-xs leading-snug ${item.done ? 'line-through text-slate-400' : 'text-slate-700'}`}>
                  {item.text}
                </span>
                <button
                  onClick={() => removeItem(item.id)}
                  className="opacity-0 group-hover:opacity-100 text-slate-300 hover:text-red-500 transition"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            ))}

            {checklists.length === 0 && (
              <p className="text-slate-400 text-center py-4 text-[11px]">No subtasks yet. Add one below!</p>
            )}
          </div>

          {/* Add New Item */}
          <div className="flex items-center gap-2 pt-1">
            <input
              type="text"
              value={newItem}
              onChange={e => setNewItem(e.target.value)}
              onKeyDown={e => e.key === 'Enter' && addItem()}
              placeholder="Add subtask…"
              className="ws-input flex-1 text-xs"
            />
            <button
              onClick={addItem}
              disabled={!newItem.trim()}
              className="ws-btn-primary py-2 px-3 shrink-0 disabled:opacity-50"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>
    </Modal>
  );
}

// ── Tasks Page ────────────────────────────────────────────
export default function Tasks() {
  const { activeCompany, user } = useAuth();
  const { canCreateTask } = usePermissions();
  const [tasks, setTasks] = useState([]);
  const [members, setMembers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filterMode, setFilterMode] = useState('ALL');
  const [showModal, setShowModal] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [newTask, setNewTask] = useState({ ...EMPTY_TASK });
  const [selectedTemplate, setSelectedTemplate] = useState('');
  const [selectedTask, setSelectedTask] = useState(null);
  const [mobileTab, setMobileTab] = useState('TODO');

  const fetchTasks = useCallback(async () => {
    if (!activeCompany) return;
    try {
      const res = await API.get(`/companies/${activeCompany.id}/tasks`);
      if (res.data.success) setTasks(res.data.tasks || []);
    } catch (err) {
      console.error('Error fetching tasks:', err);
    } finally {
      setLoading(false);
    }
  }, [activeCompany]);

  const fetchMembers = useCallback(async () => {
    if (!activeCompany) return;
    try {
      const res = await API.get(`/companies/${activeCompany.id}`);
      if (res.data.success) setMembers(res.data.company?.company_members || []);
    } catch (err) {
      console.error('Error loading members:', err);
    }
  }, [activeCompany]);

  useEffect(() => {
    setLoading(true);
    fetchTasks();
    fetchMembers();
  }, [fetchTasks, fetchMembers]);

  // Apply a template to the new task form
  const applyTemplate = (templateName) => {
    const tpl = TASK_TEMPLATES.find(t => t.name === templateName);
    if (!tpl) return;
    setNewTask(prev => ({
      ...prev,
      title: tpl.name,
      description: tpl.description,
      priority: tpl.priority,
      checklists: tpl.checklists.map(c => ({ ...c, id: Date.now().toString() + Math.random() })),
    }));
    setSelectedTemplate(templateName);
  };

  const handleCreateTask = async (e) => {
    e.preventDefault();
    if (!newTask.title.trim()) return;
    setSubmitting(true);
    try {
      const res = await API.post(`/companies/${activeCompany.id}/tasks`, newTask);
      if (res.data.success) {
        toast.success('Task created!');
        setShowModal(false);
        setNewTask({ ...EMPTY_TASK });
        setSelectedTemplate('');
        fetchTasks();
      }
    } catch (err) {
      console.error('Error creating task:', err);
      toast.error(err.response?.data?.message || 'Failed to create task.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleUpdateStatus = useCallback(async (taskId, newStatus) => {
    setTasks(prev => prev.map(t => t.id === taskId ? { ...t, status: newStatus } : t));
    try {
      await API.patch(`/companies/${activeCompany.id}/tasks/${taskId}/status`, { status: newStatus });
    } catch (err) {
      toast.error('Failed to update task status.');
      fetchTasks();
    }
  }, [activeCompany, fetchTasks]);

  const handleChecklistUpdate = useCallback((taskId, updatedChecklists) => {
    setTasks(prev => prev.map(t => t.id === taskId ? { ...t, checklists: updatedChecklists } : t));
    // Sync selectedTask
    setSelectedTask(prev => prev && prev.id === taskId ? { ...prev, checklists: updatedChecklists } : prev);
  }, []);

  const displayedTasks = tasks.filter(t => filterMode === 'MY_TASKS' ? t.assigned_to === user?.id : true);
  const myTaskCount = tasks.filter(t => t.assigned_to === user?.id).length;

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="h-10 skeleton-shimmer rounded-2xl max-w-xs" />
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-5">
          <CardSkeleton /><CardSkeleton /><CardSkeleton /><CardSkeleton />
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5 animate-fade-in">
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight flex items-center gap-2.5">
            <CheckSquare className="w-7 h-7 text-[#3f6212] shrink-0" />
            <span>Tasks Board</span>
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 font-medium mt-1">
            Track task statuses for <span className="text-slate-900 font-bold">{activeCompany?.name}</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {/* Filter Toggle */}
          <div className="bg-slate-100 p-1 rounded-2xl flex items-center border border-slate-200/80 gap-0.5">
            <button
              onClick={() => setFilterMode('ALL')}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition ${filterMode === 'ALL' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500 hover:text-slate-800'}`}
            >
              All ({tasks.length})
            </button>
            <button
              onClick={() => setFilterMode('MY_TASKS')}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1 ${filterMode === 'MY_TASKS' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500 hover:text-slate-800'}`}
            >
              <User className="w-3.5 h-3.5" />
              Mine ({myTaskCount})
            </button>
          </div>

          {canCreateTask && (
            <button onClick={() => setShowModal(true)} className="ws-btn-primary">
              <Plus className="w-4 h-4" />
              <span>New Task</span>
            </button>
          )}
        </div>
      </div>

      {/* Mobile Column Segmented Control (Visible on < lg) */}
      <div className="flex lg:hidden bg-slate-200/70 p-1 rounded-2xl gap-1 overflow-x-auto">
        {COLUMNS.map(col => {
          const count = displayedTasks.filter(t => t.status === col.id).length;
          const isSelected = mobileTab === col.id;
          return (
            <button
              key={col.id}
              onClick={() => setMobileTab(col.id)}
              className={`flex-1 py-2 px-2 rounded-xl text-xs font-bold transition flex items-center justify-center gap-1.5 whitespace-nowrap ${
                isSelected ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              <span className={`w-2 h-2 rounded-full ${col.dotClass}`} />
              <span>{col.title}</span>
              <span className={`text-[10px] px-1.5 py-0.2 rounded-full ${col.colorClass}`}>
                {count}
              </span>
            </button>
          );
        })}
      </div>

      {/* Kanban Board */}
      <div className="w-full">
        {/* Desktop View (Grid) */}
        <div className="hidden lg:grid lg:grid-cols-4 gap-4">
          {COLUMNS.map(col => {
            const colTasks = displayedTasks.filter(t => t.status === col.id);
            return (
              <div
                key={col.id}
                className="w-auto flex-shrink-0 rounded-3xl bg-white border border-slate-200/80 shadow-xs flex flex-col"
                style={{ maxHeight: 'calc(100vh - 240px)', minHeight: '360px' }}
              >
                <div className="flex items-center justify-between p-4 pb-3 border-b border-slate-100 shrink-0">
                  <div className="flex items-center gap-2">
                    <span className={`w-2 h-2 rounded-full shrink-0 ${col.dotClass}`} />
                    <h3 className="font-extrabold text-slate-900 text-xs uppercase tracking-wider">{col.title}</h3>
                  </div>
                  <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${col.colorClass}`}>
                    {colTasks.length}
                  </span>
                </div>
                <div className="flex-1 overflow-y-auto p-3 space-y-2.5 scrollbar-thin">
                  {colTasks.map(task => (
                    <TaskCard
                      key={task.id}
                      task={task}
                      userId={user?.id}
                      onUpdateStatus={handleUpdateStatus}
                      onClickTask={setSelectedTask}
                    />
                  ))}
                  {colTasks.length === 0 && (
                    <div className="flex flex-col items-center justify-center h-24 text-center gap-2">
                      <AlertCircle className="w-5 h-5 text-slate-200" />
                      <p className="text-xs text-slate-400 font-medium">No tasks</p>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* Mobile View (Single Column selected via tab) */}
        <div className="block lg:hidden">
          {COLUMNS.filter(c => c.id === mobileTab).map(col => {
            const colTasks = displayedTasks.filter(t => t.status === col.id);
            return (
              <div
                key={col.id}
                className="w-full rounded-3xl bg-white border border-slate-200/80 shadow-xs flex flex-col p-3 space-y-3"
                style={{ minHeight: '320px' }}
              >
                <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                  <div className="flex items-center gap-2">
                    <span className={`w-2 h-2 rounded-full ${col.dotClass}`} />
                    <h3 className="font-extrabold text-slate-900 text-xs uppercase tracking-wider">{col.title}</h3>
                  </div>
                  <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${col.colorClass}`}>
                    {colTasks.length} tasks
                  </span>
                </div>
                <div className="space-y-2.5">
                  {colTasks.map(task => (
                    <TaskCard
                      key={task.id}
                      task={task}
                      userId={user?.id}
                      onUpdateStatus={handleUpdateStatus}
                      onClickTask={setSelectedTask}
                    />
                  ))}
                  {colTasks.length === 0 && (
                    <div className="flex flex-col items-center justify-center py-12 text-center gap-2">
                      <AlertCircle className="w-6 h-6 text-slate-300" />
                      <p className="text-xs text-slate-400 font-semibold">No tasks in {col.title}</p>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Task Detail Modal */}
      {selectedTask && (
        <TaskDetailModal
          task={selectedTask}
          onClose={() => setSelectedTask(null)}
          onUpdate={handleChecklistUpdate}
        />
      )}

      {/* New Task Modal */}
      <Modal
        isOpen={showModal}
        onClose={() => { setShowModal(false); setNewTask({ ...EMPTY_TASK }); setSelectedTemplate(''); }}
        title="Create & Assign Task"
        footer={
          <>
            <button type="button" onClick={() => { setShowModal(false); setNewTask({ ...EMPTY_TASK }); setSelectedTemplate(''); }} className="ws-btn-secondary text-xs">
              Cancel
            </button>
            <button
              type="submit"
              form="create-task-form"
              disabled={submitting || !newTask.title.trim()}
              className="ws-btn-primary text-xs disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {submitting ? (
                <div className="w-4 h-4 border-2 border-slate-950/30 border-t-slate-950 rounded-full animate-spin" />
              ) : 'Create Task'}
            </button>
          </>
        }
      >
        <form id="create-task-form" onSubmit={handleCreateTask} className="space-y-4 text-xs">


          <div className="space-y-1">
            <label className="block text-slate-700 font-bold uppercase tracking-wide">Task Title *</label>
            <input
              type="text" required
              value={newTask.title}
              onChange={e => setNewTask({ ...newTask, title: e.target.value })}
              className="ws-input w-full"
              placeholder="e.g. Build homepage banner..."
            />
          </div>

          <div className="space-y-1">
            <label className="block text-slate-700 font-bold uppercase tracking-wide">Assign to Member</label>
            <select
              value={newTask.assignedTo}
              onChange={e => setNewTask({ ...newTask, assignedTo: e.target.value })}
              className="ws-input w-full"
            >
              <option value="">Unassigned</option>
              {members.map(m => {
                const prof = m.profiles || {};
                return (
                  <option key={m.user_id} value={m.user_id}>
                    {prof.name || 'User'} (@{prof.username || 'user'}) — {m.role}
                  </option>
                );
              })}
            </select>
          </div>

          <div className="space-y-1">
            <label className="block text-slate-700 font-bold uppercase tracking-wide">Description</label>
            <textarea
              rows={3}
              value={newTask.description}
              onChange={e => setNewTask({ ...newTask, description: e.target.value })}
              className="ws-input w-full resize-none"
              placeholder="Task details and requirements..."
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="block text-slate-700 font-bold uppercase tracking-wide">Priority</label>
              <select
                value={newTask.priority}
                onChange={e => setNewTask({ ...newTask, priority: e.target.value })}
                className="ws-input w-full"
              >
                <option value="LOW">Low</option>
                <option value="MEDIUM">Medium</option>
                <option value="HIGH">High</option>
                <option value="CRITICAL">Critical</option>
              </select>
            </div>
            <div className="space-y-1">
              <label className="block text-slate-700 font-bold uppercase tracking-wide">Deadline</label>
              <input
                type="date"
                value={newTask.deadline}
                onChange={e => setNewTask({ ...newTask, deadline: e.target.value })}
                className="ws-input w-full"
              />
            </div>
          </div>

          {/* Inline Checklist Preview */}
          {newTask.checklists?.length > 0 && (
            <div className="space-y-2 pt-2 border-t border-slate-100">
              <label className="block text-slate-700 font-bold uppercase tracking-wide flex items-center gap-1.5">
                <ClipboardList className="w-3.5 h-3.5 text-[#3f6212]" /> Checklist ({newTask.checklists.length} subtasks)
              </label>
              <div className="space-y-1.5 max-h-36 overflow-y-auto scrollbar-thin">
                {newTask.checklists.map((item, idx) => (
                  <div key={item.id} className="flex items-center gap-2">
                    <span className="w-4 h-4 rounded border-2 border-slate-300 shrink-0 flex items-center justify-center text-[9px] text-slate-400 font-bold">{idx + 1}</span>
                    <span className="text-slate-700 text-xs truncate flex-1">{item.text}</span>
                    <button
                      type="button"
                      onClick={() => setNewTask(prev => ({ ...prev, checklists: prev.checklists.filter(c => c.id !== item.id) }))}
                      className="text-slate-300 hover:text-red-400"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </form>
      </Modal>
    </div>
  );
}
