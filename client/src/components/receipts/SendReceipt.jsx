import { useCallback, useState } from 'react';
import { Check, Copy, ExternalLink, Share } from 'lucide-react';
import toast from 'react-hot-toast';
import API from '../../services/api';
import useLoad from '../../hooks/useLoad';
import Modal from '../Modal';
import { Spinner } from '../Brand';
import ThreadCheck from '../ui/ThreadCheck';
import { receiptUrl } from './receiptUrl';

/** Makes the page a customer gets, then shares it (docs/work-receipts.md). `company`: { id, name }. */
export default function SendReceipt({ company, task, onClose, onMade }) {
  const path = `/companies/${company.id}/tasks/${task.id}`;
  const [photos, setPhotos] = useState([]);
  const [picked, setPicked] = useState([]);
  const [customer, setCustomer] = useState(task.customer || '');
  const [title, setTitle] = useState(task.title.slice(0, 120));
  const [message, setMessage] = useState('');
  const [made, setMade] = useState(null);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    const [work, before] = await Promise.all([API.get(`${path}/photos`, { noSaved: true }), API.get(`${path}/receipt`, { noSaved: true })]);
    return () => {
      const all = work.data.photos;
      const last = before.data.receipt;
      const fresh = all.filter((p) => !last || p.created_at > last.created_at);
      setPhotos(all);
      setPicked((fresh.length ? fresh : all).map((p) => p.id));
      if (last) { setCustomer(last.customer); setTitle(last.title); setMessage(last.message || ''); }
    };
  }, [path]);
  const { loading, failed, reload } = useLoad(load);

  const toggle = (id) => setPicked((all) => (all.includes(id) ? all.filter((x) => x !== id) : [...all, id]));
  const make = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const { data } = await API.post(`${path}/receipt`, { customer, title, message, photoIds: picked });
      setMade(data.receipt);
      onMade?.();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not make the page. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  if (made) {
    const url = receiptUrl(made);
    const copy = async () => {
      try { await navigator.clipboard.writeText(url); toast.success('Link copied'); } catch { toast.error('Could not copy the link.'); }
    };
    return (
      <Modal isOpen onClose={onClose} title="Send to customer">
        <div className="text-center">
          <ThreadCheck className="mx-auto h-10 w-[60px]" />
          <p className="mt-3 text-lg font-semibold text-fg">The page for {made.customer} is ready</p>
          <p className="mt-1 text-sm text-fg-2">Send it now. We tell you when they answer.</p>
        </div>
        <div className="mt-6 space-y-3">
          <a data-autofocus href={`https://wa.me/?text=${encodeURIComponent(`Your work is done: ${made.title}. Please have a look and tell us if everything is fine.\n${url}\n${company.name}`)}`} target="_blank" rel="noreferrer" className="ws-btn-primary min-h-12 w-full"><Share className="h-4 w-4" /> Share on WhatsApp</a>
          <div className="grid grid-cols-2 gap-3">
            <button type="button" onClick={copy} className="ws-btn-secondary min-h-12"><Copy className="h-4 w-4" /> Copy the link</button>
            <a href={`${url}?preview=1`} target="_blank" rel="noreferrer" className="ws-btn-secondary min-h-12"><ExternalLink className="h-4 w-4" /> See the page</a>
          </div>
        </div>
        <p className="mt-4 text-center text-xs text-fg-3">They open it without an account. It works for 90 days, and you can turn it off in the task.</p>
      </Modal>
    );
  }

  return (
    <Modal isOpen onClose={onClose} title="Send to customer">
      {loading ? <div className="skeleton-shimmer h-64 w-full" aria-label="Loading" /> : failed ? (
        <button type="button" onClick={() => reload()} className="ws-btn-secondary w-full">This did not load. Try again</button>
      ) : (
        <form onSubmit={make} className="space-y-4">
          <label className="block">
            <span className="mb-1.5 block text-sm font-medium text-fg-2">Customer</span>
            <input data-autofocus required maxLength={80} value={customer} onChange={(e) => setCustomer(e.target.value)} placeholder="Sharma Clinic" autoComplete="off" className="ws-input w-full" />
          </label>
          <label className="block">
            <span className="mb-1.5 block text-sm font-medium text-fg-2">What was done</span>
            <input required maxLength={120} value={title} onChange={(e) => setTitle(e.target.value)} className="ws-input w-full" />
          </label>
          {photos.length > 0 && (
            <fieldset>
              <legend className="mb-1.5 text-sm font-medium text-fg-2">Photos they see</legend>
              <div className="grid grid-cols-3 gap-2">
                {photos.map((p) => {
                  const on = picked.includes(p.id);
                  return (
                    <button key={p.id} type="button" aria-pressed={on} aria-label={`${p.kind === 'BEFORE' ? 'Before' : 'After'} photo`} onClick={() => toggle(p.id)} className={`relative overflow-hidden rounded-lg bg-surface-2 ${on ? 'outline-2 outline-offset-2 outline-accent' : ''}`}>
                      <img src={p.url} alt="" className={`aspect-square w-full object-cover ${on ? '' : 'opacity-40'}`} />
                      <span className="absolute bottom-1 left-1 rounded bg-black/70 px-1.5 py-0.5 text-2xs text-white">{p.kind === 'BEFORE' ? 'Before' : 'After'}</span>
                      {on && <span className="absolute right-1 top-1 rounded-full bg-accent p-0.5 text-white"><Check className="h-3.5 w-3.5" strokeWidth={3} /></span>}
                    </button>
                  );
                })}
              </div>
            </fieldset>
          )}
          <label className="block">
            <span className="mb-1.5 block text-sm font-medium text-fg-2">Message (optional)</span>
            <textarea rows={2} maxLength={300} value={message} onChange={(e) => setMessage(e.target.value)} className="ws-input w-full resize-none" />
          </label>
          <button type="submit" disabled={saving || !customer.trim() || !title.trim()} className="ws-btn-primary min-h-12 w-full">{saving && <Spinner className="w-4" />}Make the page</button>
          <p className="text-center text-xs text-fg-3">They see only what is here. Nothing else from your company.</p>
        </form>
      )}
    </Modal>
  );
}
