import React, { useState, useCallback } from 'react';
import { Link, useParams, useNavigate } from 'react-router-dom';
import EmptyState from '../components/EmptyState';
import PageHeader from '../components/PageHeader';
import ProgressBar from '../components/okr/ProgressBar';
import Avatar from '../components/ui/Avatar';
import { ChatIcon, ProjectsIcon, TasksIcon } from '../components/Icons';

const STAGES = {
  TODO: { label: 'To do', dot: 'bg-fg-3' },
  IN_PROGRESS: { label: 'In progress', dot: 'bg-fg-2' },
  REVIEW: { label: 'In review', dot: 'bg-warn' },
  COMPLETED: { label: 'Done', dot: 'bg-ok' },
};
import { useAuth } from '../context/AuthContext';
import { dueOf } from '../components/tasks/taskMeta';
import useLoad from '../hooks/useLoad';
import LoadFailed from '../components/LoadFailed';
import { usePermissions } from '../hooks/usePermissions';
import useFeatures from '../hooks/useFeatures';
import useView from '../hooks/useView';
import PageTabs from '../components/PageTabs';
import ProjectMembers from '../components/projects/ProjectMembers';
import EditProject from '../components/projects/EditProject';
import toast from 'react-hot-toast';
import API from '../services/api';
import { ArrowLeft, Pencil } from 'lucide-react';
import { RouteSkeleton } from '../components/SkeletonLoader';

const ROW = 'flex items-center gap-3 px-4 py-3 sm:px-5';
/** Opens the task, for whoever may open it. */
const Row = ({ to, ...props }) => (to ? <Link to={to} {...props} /> : <div {...props} />);

export default function ProjectDetail() {
  const { projectId } = useParams();
  const has = useFeatures();
  const { activeCompany, user } = useAuth();
  const companyId = activeCompany?.id;
  const { canManageProjects, canDeleteProjects } = usePermissions();
  const navigate = useNavigate();

  const [project, setProject] = useState(null);
  const [editing, setEditing] = useState(false);
  const [opening, setOpening] = useState(false);
  const openChat = async () => {
    setOpening(true);
    try {
      const res = await API.post(`/companies/${companyId}/projects/${projectId}/chat`);
      navigate(`/chat?chat=${res.data.chat.id}`);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not open the chat. Try again.');
      setOpening(false);
    }
  };

  const load = useCallback(async () => {
    try {
      const res = await API.get(`/companies/${companyId}/projects/${projectId}`);
      return () => setProject(res.data.project);
    } catch (err) {
      if (err.response?.status === 404) return () => setProject(null);
      throw err;
    }
  }, [companyId, projectId]);
  const { loading, failed, reload } = useLoad(load, ['projects', 'tasks', 'okrs']);

  const views = [
    { value: 'tasks', label: 'Tasks', count: project?.tasks?.length },
    { value: 'people', label: 'People', count: project?.members?.length },
  ];
  const [view, open] = useView(views);

  if (loading) return <RouteSkeleton />;
  if (failed) return <LoadFailed onRetry={reload} />;

  if (!project) {
    return (
      <div className="ws-section p-12 text-center space-y-3 max-w-lg mx-auto mt-8">
        <ProjectsIcon className="w-10 h-10 text-fg-3 mx-auto" />
        <h2 className="text-base font-semibold text-fg">This project is not in {activeCompany?.name}</h2>
        <p className="text-sm text-fg-3">It may belong to another of your companies, or it was deleted.</p>
        <button onClick={() => navigate('/projects')} className="ws-btn-primary mt-2">
          Back to projects
        </button>
      </div>
    );
  }

  const tasks = project.tasks || [];
  const onProject = (project.members || []).some((m) => m.user_id === user?.id);
  const totalTasks = tasks.length;
  const completedTasks = tasks.filter(t => t.status === 'COMPLETED').length;
  const pendingTasks = totalTasks - completedTasks;
  const now = new Date();
  const overdueTasks = tasks.filter((t) => dueOf(t)?.late).length;

  const completionPercentage = project.calculatedProgress || project.progress || 0;
  const deadline = project.due_date || project.deadline;
  const elapsed = deadline && project.created_at
    ? Math.max(0, Math.min(100, ((now - new Date(project.created_at)) / Math.max(86400000, new Date(deadline) - new Date(project.created_at))) * 100))
    : null;
  const shortDate = (value) => new Date(value).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
  const urgent = project.priority === 'CRITICAL' || project.priority === 'HIGH';
  const counts = [
    ['Tasks', totalTasks, 'text-fg'],
    ['Done', completedTasks, 'text-ok'],
    ['Open', pendingTasks, 'text-fg'],
    ['Overdue', overdueTasks, overdueTasks ? 'text-bad' : 'text-fg'],
  ];

  return (
    <div className="w-full space-y-6 px-4 py-4 sm:space-y-8 sm:px-6 sm:py-6 lg:px-8">
      <Link to="/projects" className="max-lg:hidden inline-flex items-center gap-1.5 text-xs text-fg-3 hover:text-fg">
        <ArrowLeft className="h-4 w-4" aria-hidden="true" /> All projects
      </Link>

      <PageHeader
        title={project.name}
        description={project.description || 'No description.'}
        keepDescription={Boolean(project.description)}
        actions={(
          <>
            {urgent && <span className={`ws-badge max-lg:hidden ${project.priority === 'CRITICAL' ? 'ws-badge-red' : 'ws-badge-amber'}`}>{project.priority === 'CRITICAL' ? 'Critical' : 'High'} priority</span>}
            {onProject && <button type="button" onClick={openChat} disabled={opening} className="ws-btn-secondary max-lg:flex-1"><ChatIcon className="h-4 w-4" /> Chat</button>}
            {canManageProjects && (
              <button type="button" onClick={() => setEditing(true)} className="ws-btn-secondary max-lg:flex-1"><Pencil className="h-4 w-4" /> Edit</button>
            )}
            <Link to="/tasks" state={{ projectId: project.id }} className="ws-btn-primary max-lg:flex-1"><TasksIcon className="h-4 w-4" /> Tasks</Link>
          </>
        )}
      />

      {urgent && <p className={`text-sm lg:hidden ${project.priority === 'CRITICAL' ? 'text-bad' : 'text-warn'}`}>{project.priority === 'CRITICAL' ? 'Critical' : 'High'} priority</p>}

      {project.goal && has('GOALS') && (
        <Link to={`/okrs/${project.goal.id}`} className="block text-sm text-fg-3 hover:text-fg">Helps the goal <span className="font-medium text-fg-2">{project.goal.title}</span></Link>
      )}

      <section className="ws-section p-4 sm:p-5" aria-label="Progress">
        <div className="flex items-baseline justify-between gap-3">
          <p className="font-display font-medium text-3xl tabular-nums text-fg">{completionPercentage}%</p>
          <p className="text-xs text-fg-3">{Number(project.budget) > 0 && <span>Budget <span className="font-mono">{Number(project.budget).toLocaleString()}</span> · </span>}{deadline ? `Due ${shortDate(deadline)}` : 'No deadline'}</p>
        </div>
        <div className="mt-3"><ProgressBar value={completionPercentage} elapsed={elapsed} tone="bg-fg-2" label="Project progress" /></div>
        {elapsed !== null && <p className="mt-3 text-xs text-fg-3"><span className="lg:hidden">The red mark is today.</span><span className="max-lg:hidden">The marker is today. The bar is how much of the work is done.</span></p>}
        <dl className="mt-4 grid grid-cols-4 gap-3 border-t border-line pt-4">
          {counts.map(([label, value, tone]) => (
            <div key={label}>
              <dt className="text-xs text-fg-3">{label}</dt>
              <dd className={`mt-0.5 font-display font-medium text-2xl tabular-nums ${tone}`}>{value}</dd>
            </div>
          ))}
        </dl>
      </section>

      <PageTabs views={views} view={view} onChange={open} />

      {view === 'people' && <ProjectMembers
        companyId={activeCompany.id}
        projectId={project.id}
        members={project.members || []}
        canManage={canManageProjects}
        onChanged={reload}
      />}

      {view === 'tasks' && <section className="ws-section overflow-hidden" aria-labelledby="project-tasks">
        <h2 id="project-tasks" className="sr-only">Tasks in this project</h2>
        {tasks.length === 0 ? (
          <EmptyState small scene="tasks" title="No tasks yet. Add one from My work and choose this project." />
        ) : (
          <ul className="divide-y divide-line">
            {tasks.map((t) => {
              const subtasks = t.subtasks || [];
              const done = subtasks.filter((s) => s.status === 'COMPLETED').length;
              const stage = STAGES[t.status] || STAGES.TODO;
              return (
                <li key={t.id}>
                <Row {...(canManageProjects || t.assigned_to === user?.id ? { to: '/tasks', state: { openTask: t.id }, className: `${ROW} transition-colors hover:bg-surface-2/60 active:bg-surface-2` } : { className: ROW })}>
                  <span className={`h-2 w-2 shrink-0 rounded-[2px] ${stage.dot}`} aria-hidden="true" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm text-fg">{t.title}</span>
                    <span className={`block truncate text-xs ${!subtasks.length && dueOf(t)?.late ? 'text-bad' : 'text-fg-3'}`}>
                      {subtasks.length ? `${done} of ${subtasks.length} steps done` : dueOf(t)?.text || 'No date'}
                    </span>
                  </span>
                  <span className="shrink-0 text-xs text-fg-2">{stage.label}</span>
                  {t.assignee && <Avatar name={t.assignee.name} src={t.assignee.avatar_url} size="sm" />}
                </Row>
                </li>
              );
            })}
          </ul>
        )}
      </section>}

      {editing && (
        <EditProject
          companyId={companyId}
          project={project}
          canDelete={canDeleteProjects}
          onClose={() => setEditing(false)}
          onSaved={reload}
          onDeleted={() => navigate('/projects', { replace: true })}
        />
      )}
    </div>
  );
}
