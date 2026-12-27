import { useState } from 'react';
import toast from 'react-hot-toast';
import API from '../../services/api';
import { longDay } from '../../utils/days';
import Modal from '../Modal';
import { Spinner } from '../Brand';
import PhotoPicks from './PhotoPicks';
import ShareLink from './ShareLink';
import { dayPageUrl } from './receiptUrl';

/** Makes the page about one day of work for a customer, then shares it (docs/site-diary.md). `tasks`: approved ones. */
export default function SendDay({ company, day, customer, phone, tasks, last, onClose, onMade }) {
  const [work, setWork] = useState(() => tasks.map((t) => ({ task: t.id, on: true, photos: t.photos.map((p) => p.id) })));
  const [message, setMessage] = useState(last?.message || '');
  const [made, setMade] = useState(null);
  const [saving, setSaving] = useState(false);

  const change = (id, patch) => setWork((all) => all.map((w) => (w.task === id ? { ...w, ...patch(w) } : w)));
  const chosen = work.filter((w) => w.on);
  const make = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const { data } = await API.post(`/companies/${company.id}/dashboard/day/customer`, { day, customer, message, work: chosen.map(({ task, photos }) => ({ task, photos })) });
      setMade(data.page);
      onMade();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not make the page. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  if (made) {
    const url = dayPageUrl(made);
    return (
      <Modal isOpen onClose={onClose} title="Send to customer">
        <ShareLink url={url} customer={made.customer} phone={phone} note="Send it now." message={`Our work for you on ${longDay(made.day)}:\n${url}\n${company.name}`} foot="They open it without an account. It works for 90 days, and you can turn it off here." />
      </Modal>
    );
  }
  return (
    <Modal isOpen onClose={onClose} title="Send to customer">
      <form onSubmit={make} className="space-y-5">
        <fieldset>
          <legend className="text-sm font-medium text-fg-2">What {customer} sees</legend>
          <ul className="mt-1 divide-y divide-line">
            {tasks.map((t) => {
              const { on, photos } = work.find((w) => w.task === t.id);
              return (
                <li key={t.id} className="py-3">
                  <label className="flex min-h-9 items-center gap-3 text-sm text-fg">
                    <input type="checkbox" checked={on} onChange={() => change(t.id, (w) => ({ on: !w.on }))} className="h-5 w-5 shrink-0 accent-accent" />
                    <span className="min-w-0 break-words">{t.title}</span>
                  </label>
                  {on && t.photos.length > 0 && (
                    <div className="mt-2 pl-8"><PhotoPicks photos={t.photos} picked={photos} onToggle={(id) => change(t.id, (w) => ({ photos: w.photos.includes(id) ? w.photos.filter((x) => x !== id) : [...w.photos, id] }))} /></div>
                  )}
                </li>
              );
            })}
          </ul>
        </fieldset>
        <label className="block">
          <span className="mb-1.5 block text-sm font-medium text-fg-2">Message (optional)</span>
          <textarea rows={2} maxLength={300} value={message} onChange={(e) => setMessage(e.target.value)} className="ws-input w-full resize-none" />
        </label>
        <button type="submit" disabled={saving || !chosen.length} className="ws-btn-primary min-h-12 w-full">{saving && <Spinner className="w-4" />}Make the page</button>
        <p className="text-center text-xs text-fg-3">They see only this, and who did it. Nothing about work that is stuck or not finished.</p>
      </form>
    </Modal>
  );
}
