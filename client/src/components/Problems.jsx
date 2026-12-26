import { useCallback, useState } from 'react';
import toast from 'react-hot-toast';
import API from '../services/api';
import useLoad from '../hooks/useLoad';
import { ago } from '../utils/ago';
import LoadFailed from './LoadFailed';
import { Spinner } from './Brand';

/** Screens that crashed for someone (docs/crash-reports.md). In the admin console. */
export default function Problems() {
  const [crashes, setCrashes] = useState(null);
  const load = useCallback(async () => {
    const { data } = await API.get('/superadmin/crashes');
    return () => setCrashes(data.crashes);
  }, []);
  const { failed, reload } = useLoad(load);

  const fixed = async (id) => {
    try {
      await API.delete(`/superadmin/crashes/${id}`);
      setCrashes((all) => all.filter((c) => c.id !== id));
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not remove it. Try again.');
    }
  };

  if (failed) return <LoadFailed onRetry={reload} />;
  if (!crashes) return <Spinner className="w-5" />;
  if (!crashes.length) return <p className="py-6 text-sm text-fg-2">No screen has crashed.</p>;
  return (
    <ul className="ws-section divide-y divide-line">
      {crashes.map((c) => (
        <li key={c.id} className="flex items-start gap-4 px-4 py-4 sm:px-5">
          <div className="min-w-0 flex-1">
            <p className="break-words text-sm font-medium text-fg">{c.message}</p>
            <p className="mt-1 text-xs text-fg-3">{c.page} · {c.times === 1 ? 'once' : `${c.times} times`} · {ago(c.last_at)} · {c.device}</p>
            <details className="mt-2 text-xs text-fg-3">
              <summary className="cursor-pointer py-1">Where in the code</summary>
              <pre className="mt-1 overflow-x-auto font-mono">{c.frames}</pre>
            </details>
          </div>
          <button type="button" onClick={() => fixed(c.id)} className="ws-btn-secondary shrink-0">Fixed</button>
        </li>
      ))}
    </ul>
  );
}
