import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { usePermissions } from '../hooks/usePermissions';
import API from '../services/api';
import { FolderKanban, Plus, Calendar, Users, ArrowRight, X } from 'lucide-react';
import toast from 'react-hot-toast';
import { CardSkeleton } from '../components/SkeletonLoader';

const EMPTY_PROJECT = { name: '', description: '', priority: 'MEDIUM', budget: '', deadline: '' };

export default function Projects() {
  const { activeCompany } = useAuth();
  const { canManage } = usePermissions();
  const navigate = useNavigate();

  const [projects, setProjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [newProject, setNewProject] = useState(EMPTY_PROJECT);

  const fetchProjects = useCallback(async () => {
    if (!activeCompany) return;
    try {
      const res = await API.get(`/companies/${activeCompany.id}/projects`);
      if (res.data.success) setProjects(res.data.projects || []);
    } catch (err) {
      console.error('Error loading projects:', err);
    } finally {
      setLoading(false);
    }
  }, [activeCompany]);

  useEffect(() => {
    setLoading(true);
    fetchProjects();
  }, [fetchProjects]);

  const handleCreateProject = async (e) => {
    e.preventDefault();
    if (!newProject.name.trim()) return;
    setSubmitting(true);
    try {
      const res = await API.post(`/companies/${activeCompany.id}/projects`, newProject);
      if (res.data.success) {
        toast.success('Project created successfully!');
        setShowModal(false);
        setNewProject(EMPTY_PROJECT);
        fetchProjects();
      }
    } catch (err) {
      console.error('Error creating project:', err);
      toast.error(err.response?.data?.message || 'Failed to create project.');
    } finally {
      setSubmitting(false);
    }
  };

  const [viewMode, setViewMode] = useState('GRID');

  if (loading) {
    return (
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        <CardSkeleton /><CardSkeleton /><CardSkeleton />
      </div>
    );
  }

  return (
    <div className="w-full px-4 sm:px-6 lg:px-8 py-4 sm:py-6 space-y-6 animate-fade-in">
      {/* --- Main Projects View (Hidden when Create View is Open) --- */}
      {!showModal && (
        <>
          {/* Header Banner */}
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div>
              <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight flex items-center gap-2.5">
                <FolderKanban className="w-7 h-7 text-[#3f6212] shrink-0" />
                <span>Company Projects</span>
              </h1>
              <p className="text-xs sm:text-sm text-slate-500 font-medium mt-1">
                Project progress tracking & management for <span className="text-slate-900 font-bold">{activeCompany?.name}</span>
              </p>
            </div>

            <div className="flex items-center gap-2 self-stretch sm:self-auto">
              {/* View Toggle */}
              <div className="bg-slate-100 p-1 rounded-xl flex items-center gap-1 text-xs font-bold">
                <button
                  onClick={() => setViewMode('GRID')}
                  className={`px-3 py-1.5 rounded-lg transition ${viewMode === 'GRID' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-500 hover:text-slate-900'}`}
                >
                  Grid View
                </button>
                <button
                  onClick={() => setViewMode('TIMELINE')}
                  className={`px-3 py-1.5 rounded-lg transition ${viewMode === 'TIMELINE' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-500 hover:text-slate-900'}`}
                >
                  Gantt Timeline
                </button>
              </div>

              {canManage && (
                <button onClick={() => setShowModal(true)} className="ws-btn-primary shrink-0">
                  <Plus className="w-4 h-4" />
                  <span>New Project</span>
                </button>
              )}
            </div>
          </div>

          {/* Grid or Timeline View */}
          {projects.length === 0 ? (
            <div className="ws-card p-12 text-center max-w-lg mx-auto border-dashed">
              <FolderKanban className="w-12 h-12 text-slate-300 mx-auto mb-3" />
              <h3 className="text-base font-extrabold text-slate-900 mb-1">No Projects Yet</h3>
              <p className="text-xs text-slate-500 mb-5">Create your first company project to start tracking work.</p>
              {canManage && (
                <button onClick={() => setShowModal(true)} className="ws-btn-primary">
                  <Plus className="w-4 h-4" />
                  <span>Create Project</span>
                </button>
              )}
            </div>
          ) : viewMode === 'TIMELINE' ? (
            /* Gantt Timeline View */
            <div className="ws-card p-6 space-y-6">
              <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                <div>
                  <h3 className="text-base font-extrabold text-slate-900">Project Milestones & Timeline</h3>
                  <p className="text-xs text-slate-500">Visual progress velocity and deadline timelines</p>
                </div>
                <span className="ws-badge ws-badge-neon text-xs">{projects.length} Active Projects</span>
              </div>

              <div className="space-y-5">
                {projects.map((proj) => {
                  const progress = proj.calculatedProgress || proj.progress || 0;
                  return (
                    <div
                      key={proj.id}
                      onClick={() => navigate(`/projects/${proj.id}`)}
                      className="p-4 rounded-2xl bg-slate-50 hover:bg-slate-100/80 border border-slate-200/80 space-y-3 cursor-pointer transition"
                    >
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                        <div>
                          <h4 className="font-extrabold text-slate-900 text-sm flex items-center gap-1.5">
                            <span>{proj.name}</span>
                            <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
                          </h4>
                          <p className="text-slate-500 font-medium">{proj.description || 'No description'}</p>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className={
                            proj.priority === 'CRITICAL' ? 'ws-badge ws-badge-red text-[10px]' :
                            proj.priority === 'HIGH' ? 'ws-badge ws-badge-amber text-[10px]' : 'ws-badge ws-badge-gray text-[10px]'
                          }>
                            {proj.priority || 'MEDIUM'}
                          </span>
                          <span className="font-mono font-extrabold text-slate-900">{progress}% Done</span>
                        </div>
                      </div>

                      {/* Gantt Timeline Bar */}
                      <div className="space-y-1">
                        <div className="w-full h-4 bg-slate-200 rounded-full overflow-hidden relative">
                          <div
                            className="h-full bg-gradient-to-r from-[#a3e635] to-emerald-500 rounded-full transition-all duration-500"
                            style={{ width: `${progress}%` }}
                          />
                        </div>
                        <div className="flex justify-between text-[10px] text-slate-400 font-mono pt-0.5">
                          <span>Created: {new Date(proj.created_at || Date.now()).toLocaleDateString()}</span>
                          {proj.deadline ? <span>Deadline: {new Date(proj.deadline).toLocaleDateString()}</span> : <span>No Deadline</span>}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {projects.map((proj) => {
                const progress = proj.calculatedProgress || proj.progress || 0;
                return (
                  <div
                    key={proj.id}
                    onClick={() => navigate(`/projects/${proj.id}`)}
                    className="ws-card p-6 space-y-4 flex flex-col justify-between hover:shadow-md transition cursor-pointer group"
                  >
                    <div className="space-y-3">
                      <div className="flex items-center justify-between">
                        <span className={
                          proj.priority === 'CRITICAL' ? 'ws-badge ws-badge-red' :
                          proj.priority === 'HIGH' ? 'ws-badge ws-badge-amber' : 'ws-badge ws-badge-gray'
                        }>
                          {proj.priority || 'MEDIUM'} PRIORITY
                        </span>
                        {proj.budget && (
                          <span className="text-xs font-mono font-extrabold text-emerald-600">${proj.budget}</span>
                        )}
                      </div>

                      <div>
                        <h3 className="text-lg font-extrabold text-slate-900 leading-snug group-hover:text-[#3f6212] transition flex items-center justify-between">
                          <span>{proj.name}</span>
                          <ArrowRight className="w-4 h-4 text-slate-400 group-hover:translate-x-1 transition" />
                        </h3>
                        <p className="text-xs text-slate-500 line-clamp-2 mt-1 font-medium">{proj.description || 'No description provided.'}</p>
                      </div>
                    </div>

                    <div className="space-y-3 pt-4 border-t border-slate-100">
                      <div className="flex justify-between text-xs">
                        <span className="text-slate-500 font-semibold">Completion %</span>
                        <span className="text-slate-900 font-extrabold">{progress}%</span>
                      </div>

                      <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-[#a3e635] rounded-full transition-all duration-300"
                          style={{ width: `${progress}%` }}
                        />
                      </div>

                      <div className="flex items-center justify-between text-xs text-slate-500 pt-1 font-medium">
                        <div className="flex items-center gap-1.5">
                          <Users className="w-3.5 h-3.5 text-slate-400" />
                          <span>{proj.tasks?.length || 0} Tasks</span>
                        </div>
                        {proj.deadline && (
                          <div className="flex items-center gap-1.5 text-slate-400 font-mono">
                            <Calendar className="w-3.5 h-3.5" />
                            <span>{new Date(proj.deadline).toLocaleDateString()}</span>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}

      {/* --- Dedicated Clean Create Project Section (Visible ONLY when showModal is true) --- */}
      {showModal && (
        <div className="w-full max-w-2xl mx-auto py-4 animate-fade-in">
          <div className="bg-white border border-slate-200 rounded-2xl shadow-sm p-5 sm:p-6 space-y-6">
            <div className="flex items-center justify-between border-b border-slate-100 pb-4">
              <h2 className="text-lg font-bold text-slate-900">Create Company Project</h2>
              <button
                type="button"
                onClick={() => { setShowModal(false); setNewProject(EMPTY_PROJECT); }}
                className="text-slate-400 hover:text-slate-600 transition-colors p-1 rounded-lg hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateProject} className="space-y-4 text-xs">
              <div className="space-y-1">
                <label className="block text-slate-700 font-bold uppercase tracking-wide">Project Name *</label>
                <input
                  type="text"
                  required
                  value={newProject.name}
                  onChange={(e) => setNewProject({ ...newProject, name: e.target.value })}
                  className="ws-input w-full"
                  placeholder="e.g. Mobile App Redesign"
                  autoFocus
                />
              </div>

              <div className="space-y-1">
                <label className="block text-slate-700 font-bold uppercase tracking-wide">Description</label>
                <textarea
                  rows={3}
                  value={newProject.description}
                  onChange={(e) => setNewProject({ ...newProject, description: e.target.value })}
                  className="ws-input w-full resize-none"
                  placeholder="Project scope and deliverables..."
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="block text-slate-700 font-bold uppercase tracking-wide">Budget ($)</label>
                  <input
                    type="number"
                    value={newProject.budget}
                    onChange={(e) => setNewProject({ ...newProject, budget: e.target.value })}
                    className="ws-input w-full"
                    placeholder="15000"
                  />
                </div>

                <div className="space-y-1">
                  <label className="block text-slate-700 font-bold uppercase tracking-wide">Deadline</label>
                  <input
                    type="date"
                    value={newProject.deadline}
                    onChange={(e) => setNewProject({ ...newProject, deadline: e.target.value })}
                    className="ws-input w-full"
                  />
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex flex-col-reverse sm:flex-row justify-end gap-2 pt-4 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => { setShowModal(false); setNewProject(EMPTY_PROJECT); }}
                  className="ws-btn-secondary text-xs w-full sm:w-auto"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting || !newProject.name.trim()}
                  className="ws-btn-primary text-xs disabled:opacity-50 w-full sm:w-auto"
                >
                  {submitting ? 'Creating...' : 'Create Project'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}