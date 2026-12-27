import { useCallback, useState } from 'react';
import API from '../../services/api';
import useLoad from '../../hooks/useLoad';
import Modal from '../Modal';
import SearchInput from '../SearchInput';
import EmptyState from '../EmptyState';
import LoadFailed from '../LoadFailed';
import Avatar from '../ui/Avatar';
import useStages from '../../hooks/useStages';
import { stageOf } from '../../utils/work';

const MOST = 50; // shown at once; the rest is found by searching

/** The tasks this person can see, open ones first, to send one into the chat. */
export default function ShareTask({ companyId, chatName, onPick, onClose }) {
  const [tasks, setTasks] = useState([]);
  const stages = useStages();
  const [query, setQuery] = useState('');
  const load = useCallback(async () => {
    const { data } = await API.get(`/companies/${companyId}/tasks`);
    return () => setTasks(data.tasks || []);
  }, [companyId]);
  const { loading, failed, reload } = useLoad(load, ['tasks']);

  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const matches = tasks
    .filter((t) => words.every((w) => `${t.title} ${t.assignee?.name || ''} ${t.customer || ''}`.toLowerCase().includes(w)))
    .sort((a, b) => (a.status === 'COMPLETED') - (b.status === 'COMPLETED'));

  return (
    <Modal isOpen onClose={onClose} title="Share a task" maxWidth="max-w-md">
      <p className="mb-3 text-sm text-fg-3">Everyone in {chatName} sees its name, who does it and how far it is.</p>
      {failed ? <LoadFailed onRetry={reload} /> : loading ? (
        <div role="status" aria-label="Loading tasks" className="space-y-3">{[0, 1, 2, 3].map((i) => <span key={i} className="skeleton-shimmer block h-11" />)}</div>
      ) : tasks.length === 0 ? <EmptyState small title="No tasks yet" description="Tasks you can see show up here." /> : (
        <>
          <SearchInput value={query} onChange={setQuery} placeholder="Find a task" label="Find a task" />
          {matches.length === 0 && <p role="status" className="py-6 text-center text-sm text-fg-3">No task has these words.</p>}
          <ul className="-mx-5 mt-3 divide-y divide-line border-t border-line">
            {matches.slice(0, MOST).map((task) => (
              <li key={task.id}>
                <button type="button" onClick={() => onPick(task)} className="flex min-h-14 w-full items-center gap-3 px-5 py-2.5 text-left hover:bg-surface-2 active:bg-surface-2">
                  <Avatar name={task.assignee?.name || '?'} src={task.assignee?.avatar_url} size="sm" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium text-fg">{task.title}</span>
                    <span className="block truncate text-xs text-fg-3">{task.assignee?.name || 'Nobody yet'}, {stageOf(stages, task).title.toLowerCase()}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
          {matches.length > MOST && <p className="pt-3 text-center text-xs text-fg-3">Showing {MOST} of {matches.length}. Search to find the others.</p>}
        </>
      )}
    </Modal>
  );
}
