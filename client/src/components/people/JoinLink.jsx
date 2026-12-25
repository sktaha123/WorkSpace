import { useCallback, useState } from 'react';
import { Copy, Share } from 'lucide-react';
import toast from 'react-hot-toast';
import API from '../../services/api';
import useLoad from '../../hooks/useLoad';
import { useConfirm } from '../../context/confirmStore';
import { Spinner } from '../Brand';

const day = (iso) => new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'long' });

/** One link for the whole team (docs/join-by-link.md). Owners and Admins only. */
export default function JoinLink({ company }) {
  const confirm = useConfirm();
  const [link, setLink] = useState(null);
  const [busy, setBusy] = useState(false);
  const path = `/companies/${company.id}/join-link`;

  const load = useCallback(async () => {
    const { data } = await API.get(path);
    return () => setLink(data.link);
  }, [path]);
  const { loading, failed, reload } = useLoad(load);

  const run = async (action, problem) => {
    setBusy(true);
    try { await action(); } catch (err) { toast.error(err.response?.data?.message || problem); } finally { setBusy(false); }
  };
  const make = () => run(async () => setLink((await API.post(path)).data.link), 'Could not make a link.');
  const turnOff = async () => {
    if (!(await confirm({ title: 'Turn off this link?', message: 'People who have it can no longer ask to join. You can make a new one.', confirmLabel: 'Turn off', tone: 'danger' }))) return;
    run(async () => { await API.delete(path); setLink(null); toast.success('The link is off'); }, 'Could not turn off the link.');
  };

  const url = link && `${window.location.origin}/join/${link.token}`;
  const copy = async () => {
    try { await navigator.clipboard.writeText(url); toast.success('Link copied'); } catch { toast.error('Could not copy. Press and hold the link instead.'); }
  };

  return (
    <section aria-labelledby="join-link">
      <h3 id="join-link" tabIndex={-1} data-autofocus className="outline-none text-sm font-semibold text-fg">Invite by link</h3>
      <p className="mt-1 text-sm text-fg-2">Anyone you send this to can ask to join as an employee. You accept each person.</p>

      {loading ? (
        <div className="skeleton-shimmer mt-4 h-12 w-full rounded-lg" aria-label="Loading" />
      ) : failed ? (
        <button type="button" onClick={() => reload()} className="ws-btn-secondary mt-4 w-full">Could not load the link. Try again</button>
      ) : !link ? (
        <button type="button" onClick={make} disabled={busy} className="ws-btn-primary mt-4 w-full">{busy && <Spinner className="w-4" />}Make a link</button>
      ) : (
        <>
          <div className="relative mt-4">
            <input readOnly value={url.replace(/^https?:\/\//, '')} aria-label="Your link" onFocus={(e) => e.target.select()} className="ws-input w-full !pr-12" />
            <button type="button" onClick={copy} aria-label="Copy the link" className="absolute inset-y-0 right-0 flex w-12 items-center justify-center text-fg-2 hover:text-fg"><Copy className="h-4 w-4" /></button>
          </div>
          <p className="mt-2 text-sm text-fg-3">Works until {day(link.expires_at)}.</p>
          <div className="mt-4 space-y-2">
            <a href={`https://wa.me/?text=${encodeURIComponent(`Join ${company.name} on Goalstrand: ${url}`)}`} target="_blank" rel="noreferrer" className="ws-btn-primary w-full"><Share className="h-4 w-4" /> Share on WhatsApp</a>
            <button type="button" onClick={turnOff} disabled={busy} className="ws-btn-secondary w-full">Turn off this link</button>
          </div>
        </>
      )}
    </section>
  );
}
