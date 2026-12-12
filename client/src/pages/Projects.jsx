import React, { useState, useEffect, useCallback } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { usePermissions } from '../hooks/usePermissions';
import API from '../services/api';
import { Plus } from 'lucide-react';
import toast from 'react-hot-toast';
import { PageSkeleton } from '../components/SkeletonLoader';
import PageHeader from '../components/PageHeader';
import ProgressBar from '../components/okr/ProgressBar';
import { ProjectsIcon } from '../components/Icons';
import EmptyState from '../components/EmptyState';
import Modal from '../components/Modal';
import { Spinner } from '../components/Brand';
import Avatar from '../components/ui/Avatar';
import MemberPicker from '../components/projects/MemberPicker';
import useWorkspacePeople from '../components/projects/useWorkspacePeople';

const EMPTY_PROJECT = { name: '', description: '', priority: 'MEDIUM', budget: '', deadline: '', memberIds: [] };

const DAY = 86400000;
const shortDate = (value) => new Date(value).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });

/** One project: what it is, then progress against the share of its time that has passed. */
function ProjectRow({ project }) {
  const progress = Math.round(Number(project.calculatedProgress || project.progress || 0));
  const deadline = project.due_date || project.deadline;
  const start = project.created_at;
  const elapsed = deadline && start
    ? Math.max(0, Math.min(100, ((Date.now() - new Date(start)) / Math.max(DAY, new Date(deadline) - new Date(start))) * 100))
    : null;
  const count = project.tasks?.length || 0;
  const late = deadline && progress < 100 && String(deadline).slice(0, 10) < new Date().toLocaleDateString('en-CA');
  const urgent = project.priority === 'CRITICAL' || project.priority === 'HIGH';

  return (
    <li>
      <Link to={`/projects/${project.id}`} className="grid gap-3 px-4 py-4 transition-colors hover:bg-surface-2 sm:px-5 lg:grid-cols-[minmax(0,5fr)_minmax(0,4fr)_48px] lg:items-center lg:gap-6">
        <span className="min-w-0">
          <span className="flex items-center gap-2">
            <span className="truncate text-sm font-medium text-fg">{project.name}</span>
            {urgent && <span className={`ws-badge ${project.priority === 'CRITICAL' ? 'ws-badge-red' : 'ws-badge-amber'}`}>{project.priority === 'CRITICAL' ? 'Critical' : 'High'}</span>}
          </span>
          <span className="mt-0.5 block truncate text-xs text-fg-3">{project.description || 'No description.'}</span>
          <span className="mt-1.5 flex flex-wrap gap-x-3 text-xs text-fg-3">
            <span>{count} task{count === 1 ? '' : 's'}</span>
            {Number(project.budget) > 0 && <span className="font-mono">${Number(project.budget).toLocaleString()}</span>}
          </span>
          {project.members?.length > 0 && (
            <span className="mt-2 flex items-center -space-x-1.5">
              {project.members.slice(0, 5).map((m) => <Avatar key={m.user_id} name={m.profile?.name || m.profile?.username} src={m.profile?.avatar_url} size="xs" className="ring-2 ring-surface" />)}
              <span className="!ml-2 text-[11px] text-fg-3">{project.members.length} {project.members.length === 1 ? 'person' : 'people'}</span>
            </span>
          )}
        </span>
        <span className="block">
          <ProgressBar value={progress} elapsed={elapsed} tone="bg-fg-2" label={`${project.name} progress`} />
          <span className="mt-2 flex justify-between gap-2 text-[11px] text-fg-3">
            <span>{start ? `Started ${shortDate(start)}` : ''}</span>
            <span className={late ? 'font-medium text-bad' : ''}>{deadline ? `${late ? 'Overdue, was due' : 'Due'} ${shortDate(deadline)}` : 'No deadline'}</span>
          </span>
        </span>
        <span className="font-mono text-xs text-fg-2 lg:text-right">{progress}%</span>
      </Link>
    </li>
  );
}

export default function Projects() {
  const { activeCompany, user } = useAuth();
  const { canManage } = usePermissions();
  const navigate = useNavigate();
  const location = useLocation();

  const [projects, setProjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [newProject, setNewProject] = useState(EMPTY_PROJECT);
  const { people, departments, failed: peopleFailed } = useWorkspacePeople(activeCompany?.id, showModal);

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
        if (res.data.membersSaved === false) toast.error(res.data.message);
        else toast.success('Project created');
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


  // "Create a project" from the top bar or the command menu lands here.
  useEffect(() => {
    if (!location.state?.create || loading) return;
    if (canManage) setShowModal(true);
    navigate(location.pathname, { replace: true, state: null });
  }, [location.state, loading]); // eslint-disable-line react-hooks/exhaustive-deps

  if (loading) {
    return (
      <PageSkeleton rows={4} />
    );
  }

  return (
    <div className="w-full px-4 sm:px-6 lg:px-8 py-4 sm:py-6 space-y-6 animate-fade-in">
          <PageHeader
            title="Projects"
            description="Tasks grouped under one deadline. Progress comes from finished tasks."
            actions={
              <>
              {/* View Toggle */}
              {canManage && (
                <button onClick={() => setShowModal(true)} className="ws-btn-primary shrink-0">
                  <Plus className="w-4 h-4" />
                  <span>New project</span>
                </button>
              )}
              </>
            }
          />

          {projects.length === 0 ? (
            <div className="ws-card">
              <EmptyState
                icon={ProjectsIcon}
                title="No projects yet"
                description={canManage ? 'A project groups related tasks and tracks them against one deadline.' : 'Projects appear here once you are added to one.'}
                action={canManage && (
                  <button onClick={() => setShowModal(true)} className="ws-btn-primary">
                    <Plus className="w-4 h-4" />
                    <span>Create project</span>
                  </button>
                )}
              />
            </div>
          ) : (
            <section className="ws-card overflow-hidden" aria-label="Projects">
              <ul className="ws-stagger divide-y divide-line">
                {projects.map((proj) => <ProjectRow key={proj.id} project={proj} />)}
              </ul>
              <p className="border-t border-line px-4 py-2.5 text-xs text-fg-3 sm:px-5">The marker is how much of the time to the deadline has passed. The bar is how much of the work is done.</p>
            </section>
          )}

      <Modal isOpen={showModal} onClose={() => { setShowModal(false); setNewProject(EMPTY_PROJECT); }} title="New project" variant="sheet">
            <form onSubmit={handleCreateProject} className="space-y-4 text-xs">
              <div className="space-y-1">
                <label htmlFor="project-name" className="block font-medium text-fg-2">Project name *</label>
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
                <label htmlFor="project-description" className="block font-medium text-fg-2">Description</label>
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
                  <label htmlFor="project-budget" className="block font-medium text-fg-2">Budget ($)</label>
                  <input id="project-budget"
                    type="number"
                    value={newProject.budget}
                    onChange={(e) => setNewProject({ ...newProject, budget: e.target.value })}
                    className="ws-input w-full"
                    placeholder="15000"
                  />
                </div>

                <div className="space-y-1">
                  <label htmlFor="project-deadline" className="block font-medium text-fg-2">Deadline</label>
                  <input id="project-deadline"
                    type="date"
                    value={newProject.deadline}
                    onChange={(e) => setNewProject({ ...newProject, deadline: e.target.value })}
                    className="ws-input w-full"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <p className="font-medium text-fg-2">People</p>
                <p className="text-[11px] text-fg-3">You are added as project lead.</p>
                <MemberPicker
                  people={people && people.filter((p) => p.id !== user?.id)}
                  departments={departments}
                  failed={peopleFailed}
                  selected={newProject.memberIds}
                  onChange={(memberIds) => setNewProject((current) => ({ ...current, memberIds }))}
                />
              </div>

              {/* Action Buttons */}
              <div className="flex flex-col-reverse sm:flex-row justify-end gap-2 pt-4 border-t border-line">
                <button
                  type="button"
                  onClick={() => { setShowModal(false); setNewProject(EMPTY_PROJECT); }}
                  className="ws-btn-secondary w-full sm:w-auto"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting || !newProject.name.trim()}
                  className="ws-btn-primary w-full sm:w-auto"
                >
                  {submitting ? <><Spinner className="w-4" /> Creating…</> : 'Create project'}
                </button>
              </div>
            </form>
      </Modal>
    </div>
  );
}