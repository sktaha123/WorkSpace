import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import useLoad from '../hooks/useLoad';
import LoadFailed from '../components/LoadFailed';
import { usePermissions } from '../hooks/usePermissions';
import API from '../services/api';
import { Plus } from 'lucide-react';
import toast from 'react-hot-toast';
import { RouteSkeleton } from '../components/SkeletonLoader';
import PageHeader from '../components/PageHeader';
import { ProjectsIcon } from '../components/Icons';
import Overview from '../components/phone/Overview';
import { PROJECT_PACE, projectPace } from '../utils/project';
import { useIsPhone } from '../hooks/useIsPhone';
import EmptyState from '../components/EmptyState';
import Modal from '../components/Modal';
import { Spinner } from '../components/Brand';
import MemberPicker from '../components/projects/MemberPicker';
import ProjectFields from '../components/projects/ProjectFields';
import useWorkspacePeople from '../components/projects/useWorkspacePeople';

import ProjectRow from '../components/projects/ProjectRow';
const EMPTY_PROJECT = { name: '', description: '', priority: 'MEDIUM', budget: '', deadline: '', objectiveId: '', memberIds: [] };



export default function Projects() {
  const { activeCompany, user } = useAuth();
  const companyId = activeCompany?.id;
  const { canManage } = usePermissions();
  const navigate = useNavigate();
  const location = useLocation();

  const [projects, setProjects] = useState([]);
  const isPhone = useIsPhone();
  const [pace, setPace] = useState(null); // phones: the overview filters the list by pace
  const [showModal, setShowModal] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [newProject, setNewProject] = useState(EMPTY_PROJECT);
  const { people, departments, failed: peopleFailed } = useWorkspacePeople(activeCompany?.id, showModal);

  const load = useCallback(async () => {
    const res = await API.get(`/companies/${companyId}/projects`);
    return () => setProjects(res.data.projects || []);
  }, [companyId]);
  const { loading, failed, reload } = useLoad(load, ['projects', 'tasks']);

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
        reload();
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

  if (loading) return <RouteSkeleton />;
  if (failed) return <LoadFailed onRetry={reload} />;

  const paceOf = new Map(projects.map((p) => [p.id, projectPace(p).pace]));
  const paceCount = (key) => projects.filter((p) => paceOf.get(p.id) === key).length;
  const trouble = [paceCount('OVERDUE') && `${paceCount('OVERDUE')} overdue`, paceCount('BEHIND') && `${paceCount('BEHIND')} behind`].filter(Boolean).join(', ');
  const listed = isPhone && pace && paceCount(pace) ? projects.filter((p) => paceOf.get(p.id) === pace) : projects;

  return (
    <div className="w-full px-4 sm:px-6 lg:px-8 py-4 sm:py-6 space-y-6 animate-fade-in">
          <PageHeader
            title={canManage ? 'Projects' : 'My projects'}
            description="Tasks grouped under one deadline. Progress comes from finished tasks."
            actions={
              <>
              {canManage && (
                <button onClick={() => setShowModal(true)} className="ws-btn-primary shrink-0 max-lg:hidden">
                  <Plus className="w-4 h-4" />
                  <span>New project</span>
                </button>
              )}
              </>
            }
          />

          {projects.length === 0 ? (
            <div className="ws-section">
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
            <>
            <Overview
              headline={trouble || (paceCount('ON_PACE') ? 'No project is behind' : 'Nothing is running late')}
              note={`${projects.length} ${projects.length === 1 ? 'project' : 'projects'}`}
              segments={Object.keys(PROJECT_PACE)
                .map((key) => ({ key, label: PROJECT_PACE[key].label, bar: PROJECT_PACE[key].bar, value: paceCount(key) }))
                .filter((s) => s.value > 0)}
              selected={pace}
              onSelect={setPace}
            />
            <section className="ws-section overflow-hidden" aria-label="Projects">
              <ul className="ws-stagger divide-y divide-line">
                {listed.map((proj) => <ProjectRow key={proj.id} project={proj} />)}
              </ul>
              <p className="border-t border-line px-4 py-2.5 text-xs text-fg-3 sm:px-5">The marker is how much of the time to the deadline has passed. The bar is how much of the work is done.</p>
            </section>
            </>
          )}

      <Modal isOpen={showModal} onClose={() => { setShowModal(false); setNewProject(EMPTY_PROJECT); }} title="New project" variant="sheet">
            <form onSubmit={handleCreateProject} className="space-y-4 text-xs">
              <ProjectFields value={newProject} onChange={setNewProject} companyId={companyId} />

              <div className="space-y-1">
                <p className="font-medium text-fg-2">People</p>
                <p className="text-2xs text-fg-3">You are added as project lead.</p>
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