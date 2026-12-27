import { useCallback, useState } from 'react';
import toast from 'react-hot-toast';
import API from '../../services/api';
import useLoad from '../../hooks/useLoad';
import { sameName } from '../../utils/customers';
import Modal from '../Modal';
import { Spinner } from '../Brand';
import PhotoPicks from './PhotoPicks';
import ShareLink from './ShareLink';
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
    return (
      <Modal isOpen onClose={onClose} title="Send to customer">
        <ShareLink url={url} customer={made.customer} phone={sameName(made.customer, task.customer) ? task.contact?.phone : null} note="Send it now. We tell you when they answer." message={`Your work is done: ${made.title}. Please have a look and tell us if everything is fine.\n${url}\n${company.name}`} foot="They open it without an account. It works for 90 days, and you can turn it off in the task." />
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
              <PhotoPicks photos={photos} picked={picked} onToggle={toggle} />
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
