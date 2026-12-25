import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import toast from 'react-hot-toast';
import API from '../../services/api';
import { useIsPhone } from '../../hooks/useIsPhone';
import { shrinkPhoto, WORK_PIXELS } from '../../utils/photo';
import Modal from '../Modal';
import { Spinner } from '../Brand';
import { CameraIcon } from '../Icons';
import Camera from '../photos/Camera';
import { tr } from '../../utils/language';

const LABEL = 'mb-1.5 block text-xs font-medium text-fg-2';
const Optional = () => <span className="font-normal text-fg-3">{tr('(optional)')}</span>;

/** An employee says what needs doing, with a photo if that helps. A manager decides (docs/suggest-a-task.md). */
export default function SuggestTask({ companyId, onClose, onSent }) {
  const isPhone = useIsPhone();
  const [form, setForm] = useState({ title: '', customer: '', note: '' });
  const [photo, setPhoto] = useState(null); // { file, url, takenAt, inApp }
  const [camera, setCamera] = useState(false);
  const [sending, setSending] = useState(false);
  useEffect(() => () => { if (photo) URL.revokeObjectURL(photo.url); }, [photo]);

  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value });
  const add = async ({ file, takenAt, inApp }) => {
    setCamera(false);
    try {
      const small = inApp ? file : (await shrinkPhoto(file, WORK_PIXELS)).file;
      setPhoto({ file: small, url: URL.createObjectURL(small), takenAt, inApp });
    } catch (err) {
      toast.error(err.message);
    }
  };
  const send = async (e) => {
    e.preventDefault();
    setSending(true);
    const body = new FormData();
    Object.entries(form).forEach(([key, value]) => body.append(key, value.trim()));
    if (photo) {
      body.append('inApp', String(photo.inApp));
      body.append('age', String(Math.round(performance.now() - photo.takenAt)));
      body.append('file', photo.file);
    }
    try {
      await API.post(`/companies/${companyId}/tasks/suggestions`, body, { headers: { 'Content-Type': 'multipart/form-data' } });
      navigator.vibrate?.(12);
      toast.success(tr('Sent to your manager'));
      onSent();
      onClose();
    } catch (err) {
      toast.error(err.response?.data?.message || tr('Could not send that. Please try again.'));
      setSending(false);
    }
  };

  return (
    <>
      <Modal isOpen onClose={onClose} title={tr('Suggest a task')}>
        <form onSubmit={send} className="space-y-4">
          <label className="block">
            <span className={LABEL}>{tr('What needs to be done')}</span>
            <input value={form.title} onChange={set('title')} placeholder={tr('The pump in room 4 is leaking')} maxLength={120} required autoComplete="off" className="ws-input" data-autofocus />
          </label>
          {photo ? (
            <div className="relative overflow-hidden rounded-xl bg-surface-2">
              <img src={photo.url} alt={tr('What needs to be done')} className="aspect-[4/3] w-full object-cover" />
              <button type="button" onClick={() => setPhoto(null)} aria-label={tr('Remove the photo')} className="absolute right-0 top-0 flex h-11 w-11 items-center justify-center text-white"><span className="rounded-full bg-black/70 p-1"><X className="h-4 w-4" /></span></button>
            </div>
          ) : isPhone ? (
            <button type="button" onClick={() => setCamera(true)} className="ws-btn-secondary min-h-12 w-full"><CameraIcon className="h-5 w-5" /> {tr('Add a photo')}</button>
          ) : (
            <label className="ws-btn-secondary w-full cursor-pointer focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-fg">
              <CameraIcon className="h-5 w-5" /> {tr('Add a photo')}
              <input type="file" accept="image/*" className="sr-only" onChange={(e) => { const [file] = e.target.files; if (file) add({ file, takenAt: performance.now(), inApp: false }); e.target.value = ''; }} />
            </label>
          )}
          <label className="block">
            <span className={LABEL}>{tr('Customer')} <Optional /></span>
            <input value={form.customer} onChange={set('customer')} placeholder="Sharma Clinic" maxLength={80} autoComplete="off" className="ws-input" />
          </label>
          <label className="block">
            <span className={LABEL}>{tr('Anything else')} <Optional /></span>
            <textarea rows={2} value={form.note} onChange={set('note')} maxLength={500} className="ws-input resize-none" />
          </label>
          <button type="submit" disabled={sending || !form.title.trim()} className="ws-btn-primary min-h-12 w-full">{sending ? <><Spinner className="w-4" /> {tr('Sending')}</> : tr('Send to my manager')}</button>
          <p className="text-center text-xs text-fg-3">{tr('It becomes a task when your manager accepts it.')}</p>
        </form>
      </Modal>
      {camera && <Camera startWith="BEFORE" single onPhoto={add} onClose={() => setCamera(false)} />}
    </>
  );
}
