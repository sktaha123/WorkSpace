import React, { useState, useEffect, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import API from '../services/api';
import {
  FolderKanban, CheckCircle2, Clock, AlertCircle, Plus,
  ArrowLeft, Calendar, DollarSign, User, CheckSquare
} from 'lucide-react';
import toast from 'react-hot-toast';
import { CardSkeleton } from '../components/SkeletonLoader';

export default function ProjectDetail() {
  const { projectId } = useParams();
  const { activeCompany } = useAuth();
  const navigate = useNavigate();

  const [project, setProject] = useState(null);
  const [loading, setLoading] = useState(true);

  const fetchProjectDetails = useCallback(async () => {
    if (!activeCompany || !projectId) return;
    try {
      const res = await API.get(`/companies/${activeCompany.id}/projects/${projectId}`);
      if (res.data.success) {
        setProject(res.data.project);
      }
    } catch (err) {
      console.error('Fetch project error:', err);
      toast.error('Project not found.');
    } finally {
      setLoading(false);
    }
  }, [activeCompany, projectId]);

  useEffect(() => {
    setLoading(true);
    fetchProjectDetails();
  }, [fetchProjectDetails]);

  if (loading) {
    return <CardSkeleton count={3} />;
  }

  if (!project) {
    return (
      <div className="ws-card p-12 text-center space-y-3 max-w-lg mx-auto mt-8">
        <FolderKanban className="w-12 h-12 text-slate-300 mx-auto" />
        <h2 className="text-lg font-extrabold text-slate-900">Project Not Found</h2>
        <button onClick={() => navigate('/projects')} className="ws-btn-primary py-2 px-4 text-xs mt-2">
          Back to Projects
        </button>
      </div>
    );
  }

  const tasks = project.tasks || [];
  const totalTasks = tasks.length;
  const completedTasks = tasks.filter(t => t.status === 'COMPLETED').length;
  const pendingTasks = totalTasks - completedTasks;
  const now = new Date();
  const overdueTasks = tasks.filter(t => t.deadline && new Date(t.deadline) < now && t.status !== 'COMPLETED').length;

  const completionPercentage = project.calculatedProgress || 0;

  return (
    <div className="w-full px-4 sm:px-6 lg:px-8 py-4 sm:py-6 space-y-6 animate-fade-in">
      {/* Back Button */}
      <button
        onClick={() => navigate('/projects')}
        className="flex items-center gap-2 text-xs font-extrabold text-slate-600 hover:text-slate-900 transition"
      >
        <ArrowLeft className="w-4 h-4" />
        <span>Back to Projects</span>
      </button>

      {/* Project Overview Card */}
      <div className="ws-card p-6 sm:p-8 space-y-6">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <h1 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">{project.name}</h1>
              <span className={`ws-badge ${
                project.priority === 'HIGH' || project.priority === 'CRITICAL' ? 'ws-badge-red' : 'ws-badge-amber'
              }`}>
                {project.priority || 'MEDIUM'}
              </span>
            </div>
            <p className="text-xs text-slate-500 font-medium max-w-2xl">{project.description || 'No description provided.'}</p>
          </div>

          <button
            onClick={() => navigate(`/tasks`)}
            className="ws-btn-primary py-2.5 px-5 text-xs shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>Manage Tasks</span>
          </button>
        </div>

        {/* Dynamic Project Completion Progress */}
        <div className="space-y-2 pt-2 border-t border-slate-100">
          <div className="flex items-center justify-between text-xs font-extrabold">
            <span className="text-slate-700">Project Completion Progress</span>
            <span className="text-[#3f6212] font-black text-sm">{completionPercentage}%</span>
          </div>
          <div className="w-full h-3 rounded-full bg-slate-100 overflow-hidden p-0.5 border border-slate-200">
            <div
              className="h-full rounded-full bg-[#a3e635] transition-all duration-500 ease-out shadow-xs"
              style={{ width: `${completionPercentage}%` }}
            />
          </div>
        </div>
      </div>

      {/* Stat Cards Breakdown */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <div className="ws-card p-5 space-y-1">
          <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">Total Tasks</span>
          <p className="text-2xl font-black text-slate-900">{totalTasks}</p>
        </div>
        <div className="ws-card p-5 space-y-1">
          <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">Completed Tasks</span>
          <p className="text-2xl font-black text-emerald-600">{completedTasks}</p>
        </div>
        <div className="ws-card p-5 space-y-1">
          <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">Pending Tasks</span>
          <p className="text-2xl font-black text-amber-600">{pendingTasks}</p>
        </div>
        <div className="ws-card p-5 space-y-1">
          <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">Overdue Tasks</span>
          <p className="text-2xl font-black text-red-600">{overdueTasks}</p>
        </div>
      </div>

      {/* Tasks Table */}
      <div className="ws-card overflow-hidden">
        <div className="p-4 border-b border-slate-100 flex items-center justify-between">
          <h2 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
            <CheckSquare className="w-4 h-4 text-[#3f6212]" />
            <span>Tasks Belonging to {project.name}</span>
          </h2>
        </div>

        <div className="divide-y divide-slate-100">
          {tasks.length === 0 ? (
            <div className="p-8 text-center text-slate-400 font-medium text-xs">
              No tasks added to this project yet.
            </div>
          ) : (
            tasks.map(t => {
              const subtasks = t.subtasks || [];
              let taskProgress = 0;
              if (subtasks.length === 0) {
                taskProgress = t.status === 'COMPLETED' ? 100 : 0;
              } else {
                const completedSubtasks = subtasks.filter(s => s.status === 'COMPLETED').length;
                taskProgress = Math.round((completedSubtasks / subtasks.length) * 100);
              }

              return (
                <div key={t.id} className="p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 hover:bg-slate-50 transition border-b border-slate-50 last:border-0">
                  <div className="min-w-0 flex-1 w-full">
                    <p className="text-xs font-extrabold text-slate-900 truncate">{t.title}</p>
                    <p className="text-[10px] text-slate-500 font-medium line-clamp-1">{t.description || 'No description'}</p>
                    
                    {/* Task Mini Progress Bar */}
                    <div className="mt-2.5 flex items-center gap-2 max-w-xs">
                      <div className="flex-1 h-1.5 rounded-full bg-slate-200 overflow-hidden">
                        <div 
                          className="h-full bg-blue-500 transition-all duration-500 ease-out" 
                          style={{ width: `${taskProgress}%` }} 
                        />
                      </div>
                      <span className="text-[9px] font-black text-slate-500 w-6 text-right">{taskProgress}%</span>
                    </div>
                  </div>

                  <div className="flex items-center gap-3 shrink-0 self-end sm:self-auto mt-2 sm:mt-0">
                    <span className={`ws-badge text-[9px] ${
                      t.status === 'COMPLETED' ? 'ws-badge-neon' : 'ws-badge-gray'
                    }`}>
                      {t.status}
                    </span>
                    {t.assignee && (
                      <div className="w-6 h-6 rounded-full bg-slate-900 text-white text-[9px] font-bold flex items-center justify-center">
                        {t.assignee.name?.charAt(0)}
                      </div>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
