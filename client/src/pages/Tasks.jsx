import React, { useState, useEffect, useCallback } from 'react';
import { useAuth } from '../context/AuthContext';
import API from '../services/api';
import { CheckSquare, User, Plus, X, Flag } from 'lucide-react';
import toast from 'react-hot-toast';
import { CardSkeleton } from '../components/SkeletonLoader';

const COLUMNS = [
  { id: 'TODO', title: 'To Do', color: 'bg-slate-100 text-slate-600', border: 'border-slate-200' },
  { id: 'IN_PROGRESS', title: 'In Progress', color: 'bg-blue-100 text-blue-700', border: 'border-blue-200' },
  { id: 'REVIEW', title: 'Under Review', color: 'bg-amber-100 text-amber-700', border: 'border-amber-200' },
  { id: 'COMPLETED', title: 'Completed', color: 'bg-emerald-100 text-emerald-700', border: 'border-emerald-200' },
];

const PRIORITY_STYLES = {
  CRITICAL: 'bg-red-100 text-red-700 border border-red-200',
  HIGH: 'bg-amber-100 text-amber-700 border border-amber-200',
  MEDIUM: 'bg-blue-100 text-blue-700 border border-blue-200',
  LOW: 'bg-slate-100 text-slate-600 border border-slate-200',
};

export default function Tasks() {
  const { activeCompany, user } = useAuth();
  const [tasks, setTasks] = useState([]);
  const [members, setMembers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filterMode, setFilterMode] = useState('ALL');
  const [showModal, setShowModal] = useState(false);
  const [newTask, setNewTask] = useState({
    title: '', description: '', priority: 'MEDIUM', deadline: '', assignedTo: ''
  });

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
    fetchTasks();
    fetchMembers();
  }, [fetchTasks, fetchMembers]);

  const handleCreateTask = async (e) => {
    e.preventDefault();
    try {
      const res = await API.post(`/companies/${activeCompany.id}/tasks`, newTask);
      if (res.data.success) {
        toast.success('Task created and assigned!');
        setShowModal(false);
        setNewTask({ title: '', description: '', priority: 'MEDIUM', deadline: '', assignedTo: '' });
        fetchTasks();
      }
    } catch (err) {
      console.error('Error creating task:', err);
      toast.error(err.response?.data?.message || 'Failed to create task.');
    }
  };

  const handleUpdateStatus = async (taskId, newStatus) => {
    try {
      const res = await API.patch(`/companies/${activeCompany.id}/tasks/${taskId}/status`, { status: newStatus });
      if (res.data.success) {
        // Optimistic update
        setTasks(prev => prev.map(t => t.id === taskId ? { ...t, status: newStatus } : t));
      }
    } catch (err) {
      console.error('Error updating status:', err);
      toast.error('Failed to update task status.');
    }
  };

  const displayedTasks = tasks.filter((t) =>
    filterMode === 'MY_TASKS' ? t.assigned_to === user?.id : true
  );
  const myTaskCount = tasks.filter(t => t.assigned_to === user?.id).length;

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="h-10 skeleton-shimmer rounded-2xl max-w-xs" />
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-5">
          <CardSkeleton />
          <CardSkeleton />
          <CardSkeleton />
          <CardSkeleton />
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
            <CheckSquare className="w-7 h-7 text-[#3f6212]" />
            <span>Tasks Kanban Board</span>
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 font-medium mt-1">
            Manage & track task statuses for <span className="text-slate-900 font-bold">{activeCompany?.name}</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {/* Filter Toggle */}
          <div className="bg-slate-100 p-1 rounded-2xl flex items-center border border-slate-200">
            <button
              onClick={() => setFilterMode('ALL')}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition ${
                filterMode === 'ALL' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              All ({tasks.length})
            </button>
            <button
              onClick={() => setFilterMode('MY_TASKS')}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1 ${
                filterMode === 'MY_TASKS' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <User className="w-3.5 h-3.5" />
              <span>Mine ({myTaskCount})</span>
            </button>
          </div>

          <button onClick={() => setShowModal(true)} className="ws-btn-primary">
            <Plus className="w-4 h-4" />
            <span>New Task</span>
          </button>
        </div>
      </div>

      {/* Kanban Board — horizontal scroll on mobile, grid on desktop */}
      <div className="w-full overflow-x-auto pb-4">
        <div className="flex gap-4 min-w-max lg:min-w-0 lg:grid lg:grid-cols-4">
          {COLUMNS.map((col) => {
            const colTasks = displayedTasks.filter((t) => t.status === col.id);
            return (
              <div
                key={col.id}
                className={`w-[280px] lg:w-auto flex-shrink-0 rounded-3xl bg-white border ${col.border} shadow-xs flex flex-col min-h-[420px] max-h-[calc(100vh-260px)] overflow-hidden`}
              >
                {/* Column Header */}
                <div className="flex items-center justify-between p-4 pb-3 border-b border-slate-100 shrink-0">
                  <div className="flex items-center gap-2">
                    <span className={`w-2 h-2 rounded-full ${col.border.replace('border-', 'bg-')}`} />
                    <h3 className="font-extrabold text-slate-900 text-xs uppercase tracking-wider">{col.title}</h3>
                  </div>
                  <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${col.color}`}>
                    {colTasks.length}
                  </span>
                </div>

                {/* Tasks Scrollable Area */}
                <div className="flex-1 overflow-y-auto p-3 space-y-2.5 scrollbar-thin">
                  {colTasks.map((task) => {
                    const isMyTask = task.assigned_to === user?.id;
                    return (
                      <div
                        key={task.id}
                        className={`p-3.5 rounded-2xl bg-slate-50 border transition-all hover:shadow-sm ${
                          isMyTask ? 'border-[#a3e635]/60 hover:border-[#a3e635]' : 'border-slate-200/80 hover:border-slate-300'
                        }`}
                      >
                        {/* Priority + My Task badge */}
                        <div className="flex items-center justify-between mb-2">
                          <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full inline-flex items-center gap-1 ${PRIORITY_STYLES[task.priority] || PRIORITY_STYLES.MEDIUM}`}>
                            <Flag className="w-2.5 h-2.5" />
                            {task.priority}
                          </span>
                          {isMyTask && (
                            <span className="text-[9px] bg-[#a3e635]/20 text-[#3f6212] font-bold px-2 py-0.5 rounded-full">
                              Mine
                            </span>
                          )}
                        </div>

                        {/* Task Title & Description */}
                        <h4 className="font-extrabold text-slate-900 text-xs leading-tight line-clamp-2 mb-1">
                          {task.title}
                        </h4>
                        {task.description && (
                          <p className="text-[11px] text-slate-500 line-clamp-2 mb-2.5">{task.description}</p>
                        )}

                        {/* Deadline */}
                        {task.deadline && (
                          <p className="text-[10px] text-slate-400 font-mono mb-2.5">
                            Due: {new Date(task.deadline).toLocaleDateString()}
                          </p>
                        )}

                        {/* Footer: Assignee + Status Selector */}
                        <div className="flex items-center justify-between pt-2.5 border-t border-slate-200/60">
                          <div className="flex items-center gap-1.5">
                            <div className="w-5 h-5 rounded-full bg-slate-900 text-white font-bold text-[9px] flex items-center justify-center overflow-hidden shrink-0">
                              {task.assignee?.avatar_url ? (
                                <img src={task.assignee.avatar_url} alt="" className="w-full h-full object-cover" />
                              ) : (
                                task.assignee?.name?.charAt(0)?.toUpperCase() || '?'
                              )}
                            </div>
                            <span className="text-[10px] text-slate-600 font-semibold truncate max-w-[70px]">
                              {task.assignee?.name || 'Unassigned'}
                            </span>
                          </div>

                          <select
                            value={task.status}
                            onChange={(e) => handleUpdateStatus(task.id, e.target.value)}
                            className="bg-white text-slate-800 border border-slate-200 text-[10px] font-bold rounded-lg px-1.5 py-0.5 outline-none cursor-pointer hover:border-slate-300 transition max-w-[90px]"
                          >
                            <option value="TODO">To Do</option>
                            <option value="IN_PROGRESS">In Progress</option>
                            <option value="REVIEW">Review</option>
                            <option value="COMPLETED">Done</option>
                          </select>
                        </div>
                      </div>
                    );
                  })}

                  {colTasks.length === 0 && (
                    <div className="flex items-center justify-center h-24 text-center">
                      <p className="text-xs text-slate-400 font-medium">No tasks</p>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* New Task Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-fade-in">
          <div className="ws-card max-w-md w-full p-6 space-y-4 shadow-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-2 border-b border-slate-100 sticky top-0 bg-white z-10">
              <h3 className="text-lg font-extrabold text-slate-900">Create & Assign Task</h3>
              <button onClick={() => setShowModal(false)} className="p-1.5 rounded-full hover:bg-slate-100 text-slate-400 transition">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleCreateTask} className="space-y-4 text-xs">
              <div>
                <label className="block text-slate-700 font-bold uppercase mb-1">Task Title</label>
                <input
                  type="text" required
                  value={newTask.title}
                  onChange={(e) => setNewTask({ ...newTask, title: e.target.value })}
                  className="ws-input w-full"
                  placeholder="Build homepage banner..."
                />
              </div>

              <div>
                <label className="block text-slate-700 font-bold uppercase mb-1">Assign to Member</label>
                <select
                  value={newTask.assignedTo}
                  onChange={(e) => setNewTask({ ...newTask, assignedTo: e.target.value })}
                  className="ws-input w-full"
                >
                  <option value="">Unassigned</option>
                  {members.map((m) => {
                    const prof = m.profiles || {};
                    return (
                      <option key={m.user_id} value={m.user_id}>
                        {prof.name || 'User'} (@{prof.username || 'user'}) — {m.role}
                      </option>
                    );
                  })}
                </select>
              </div>

              <div>
                <label className="block text-slate-700 font-bold uppercase mb-1">Description</label>
                <textarea
                  rows={3}
                  value={newTask.description}
                  onChange={(e) => setNewTask({ ...newTask, description: e.target.value })}
                  className="ws-input w-full resize-none"
                  placeholder="Task details..."
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-700 font-bold uppercase mb-1">Priority</label>
                  <select
                    value={newTask.priority}
                    onChange={(e) => setNewTask({ ...newTask, priority: e.target.value })}
                    className="ws-input w-full"
                  >
                    <option value="LOW">Low</option>
                    <option value="MEDIUM">Medium</option>
                    <option value="HIGH">High</option>
                    <option value="CRITICAL">Critical</option>
                  </select>
                </div>

                <div>
                  <label className="block text-slate-700 font-bold uppercase mb-1">Deadline</label>
                  <input
                    type="date"
                    value={newTask.deadline}
                    onChange={(e) => setNewTask({ ...newTask, deadline: e.target.value })}
                    className="ws-input w-full"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-3 pt-3 border-t border-slate-100">
                <button type="button" onClick={() => setShowModal(false)} className="ws-btn-secondary text-xs">
                  Cancel
                </button>
                <button type="submit" className="ws-btn-primary text-xs">
                  Create Task
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
