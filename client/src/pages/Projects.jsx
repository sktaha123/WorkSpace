import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { usePermissions } from '../hooks/usePermissions';
import API from '../services/api';
import { FolderKanban, Plus, ArrowRight } from 'lucide-react';
import toast from 'react-hot-toast';
import { CardSkeleton } from '../components/SkeletonLoader';
import PageHeader from '../components/PageHeader';
import EmptyState from '../components/EmptyState';
import Modal from '../components/Modal';
import ProgressRing from '../components/ProgressRing';

const EMPTY_PROJECT = { name: '', description: '', priority: 'MEDIUM', budget: '', deadline: '' };

export default function Projects() {
  const { activeCompany } = useAuth();
  const { canManage } = usePermissions();
  const navigate = useNavigate();
  const location = useLocation();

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
        toast.success('Project created');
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

  // "Create a project" from the top bar or the command menu lands here.
  useEffect(() => {
    if (!location.state?.create || loading) return;
    if (canManage) setShowModal(true);
    navigate(location.pathname, { replace: true, state: null });
  }, [location.state, loading]); // eslint-disable-line react-hooks/exhaustive-deps

  if (loading) {
    return (
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        <CardSkeleton /><CardSkeleton /><CardSkeleton />
      </div>
    );
  }

  return (
    <div className="w-full px-4 sm:px-6 lg:px-8 py-4 sm:py-6 space-y-6 animate-fade-in">
          <PageHeader
            title="Projects"
            description="Where the work lives. Each ring shows progress from the project's tasks."
            actions={
              <>
              {/* View Toggle */}
              <div className="bg-slate-100 p-1 rounded-xl flex items-center gap-1 text-xs font-bold">
                <button
                  onClick={() => setViewMode('GRID')}
                  className={`px-3 py-1.5 rounded-lg transition ${viewMode === 'GRID' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-500 hover:text-slate-900'}`}
                >
                  Grid
                </button>
                <button
                  onClick={() => setViewMode('TIMELINE')}
                  className={`px-3 py-1.5 rounded-lg transition ${viewMode === 'TIMELINE' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-500 hover:text-slate-900'}`}
                >
                  Timeline
                </button>
              </div>

              {canManage && (
                <button onClick={() => setShowModal(true)} className="ws-btn-primary shrink-0">
                  <Plus className="w-4 h-4" />
                  <span>New project</span>
                </button>
              )}
              </>
            }
          />

          {/* Grid or Timeline View */}
          {projects.length === 0 ? (
            <div className="ws-card">
              <EmptyState
                icon={FolderKanban}
                title="No projects yet"
                description={canManage ? 'Create a project to group tasks and track progress.' : 'Projects appear here once a manager creates one.'}
                action={canManage && (
                  <button onClick={() => setShowModal(true)} className="ws-btn-primary">
                    <Plus className="w-4 h-4" />
                    <span>Create project</span>
                  </button>
                )}
              />
            </div>
          ) : viewMode === 'TIMELINE' ? (
            /* Timeline View */
            <div className="ws-card p-6 space-y-6">
              <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                <div>
                  <h3 className="text-base font-extrabold text-slate-900">Timeline</h3>
                  <p className="text-xs text-slate-500">Progress against each deadline</p>
                </div>
                <span className="ws-badge ws-badge-neon text-xs">{projects.length} project{projects.length === 1 ? '' : 's'}</span>
              </div>

              <div className="space-y-5">
                {projects.map((proj) => {
                  const progress = proj.calculatedProgress || proj.progress || 0;
                  const deadline = proj.due_date || proj.deadline;
                  return (
                    <div
                      key={proj.id}
                      onClick={() => navigate(`/projects/${proj.id}`)}
                      role="link"
                      tabIndex={0}
                      onKeyDown={(e) => { if (e.key === 'Enter') navigate(`/projects/${proj.id}`); }}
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

                      {/* Timeline Bar */}
                      <div className="space-y-1">
                        <div className="w-full h-4 bg-slate-200 rounded-full overflow-hidden relative">
                          <div
                            className="h-full bg-brand rounded-full transition-all duration-500"
                            style={{ width: `${progress}%` }}
                          />
                        </div>
                        <div className="flex justify-between text-[10px] text-slate-400 font-mono pt-0.5">
                          <span>Created: {new Date(proj.created_at || Date.now()).toLocaleDateString()}</span>
                          {deadline ? <span>Deadline: {new Date(deadline).toLocaleDateString()}</span> : <span>No deadline</span>}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {projects.map((proj) => {
                const progress = proj.calculatedProgress || proj.progress || 0;
                const deadline = proj.due_date || proj.deadline;
                const count = proj.tasks?.length || 0;
                return (
                  <div
                    key={proj.id}
                    onClick={() => navigate(`/projects/${proj.id}`)}
                    role="link"
                    tabIndex={0}
                    onKeyDown={(e) => { if (e.key === 'Enter') navigate(`/projects/${proj.id}`); }}
                    className="ws-card ws-card-interactive p-5 flex flex-col gap-3.5 cursor-pointer group"
                  >
                    <div className="flex items-center gap-3.5">
                      <ProgressRing value={progress} label={`${proj.name} progress`} />
                      <div className="min-w-0 flex-1">
                        <h3 className="truncate text-[15px] font-semibold text-slate-900">{proj.name}</h3>
                        <p className="text-xs text-slate-500">{deadline ? `Due ${new Date(deadline).toLocaleDateString()}` : 'No deadline'}</p>
                      </div>
                      <ArrowRight className="w-4 h-4 shrink-0 text-slate-400 group-hover:translate-x-1 transition" />
                    </div>

                    <p className="text-xs text-slate-500 line-clamp-2 flex-1">{proj.description || 'No description.'}</p>

                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                      <span className={
                        proj.priority === 'CRITICAL' ? 'ws-badge ws-badge-red' :
                        proj.priority === 'HIGH' ? 'ws-badge ws-badge-amber' : 'ws-badge ws-badge-gray'
                      }>
                        {proj.priority || 'MEDIUM'}
                      </span>
                      <span>{count} task{count === 1 ? '' : 's'}</span>
                      {Number(proj.budget) > 0 && <span className="ml-auto font-mono">${Number(proj.budget).toLocaleString()}</span>}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

      <Modal isOpen={showModal} onClose={() => { setShowModal(false); setNewProject(EMPTY_PROJECT); }} title="New project" variant="sheet">
            <form onSubmit={handleCreateProject} className="space-y-4 text-xs">
              <div className="space-y-1">
                <label htmlFor="project-name" className="block text-slate-700 font-bold uppercase tracking-wide">Project Name *</label>
                <input id="project-name"
                  type="text"
                  required
                  value={newProject.name}
                  onChange={(e) => setNewProject({ ...newProject, name: e.target.value })}
                  className="ws-input w-full"
                  placeholder="e.g. Mobile app redesign"
                  data-autofocus
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="project-description" className="block text-slate-700 font-bold uppercase tracking-wide">Description</label>
                <textarea id="project-description"
                  rows={3}
                  value={newProject.description}
                  onChange={(e) => setNewProject({ ...newProject, description: e.target.value })}
                  className="ws-input w-full resize-none"
                  placeholder="Project scope and deliverables..."
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label htmlFor="project-budget" className="block text-slate-700 font-bold uppercase tracking-wide">Budget ($)</label>
                  <input id="project-budget"
                    type="number"
                    value={newProject.budget}
                    onChange={(e) => setNewProject({ ...newProject, budget: e.target.value })}
                    className="ws-input w-full"
                    placeholder="15000"
                  />
                </div>

                <div className="space-y-1">
                  <label htmlFor="project-deadline" className="block text-slate-700 font-bold uppercase tracking-wide">Deadline</label>
                  <input id="project-deadline"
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
                  {submitting ? 'Creating…' : 'Create project'}
                </button>
              </div>
            </form>
      </Modal>
    </div>
  );
}