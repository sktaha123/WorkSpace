import { useCallback, useEffect, useRef, useState } from 'react';
import { RotateCcw, Upload, X } from 'lucide-react';
import toast from 'react-hot-toast';
import API from '../../services/api';
import useLoad from '../../hooks/useLoad';
import { useIsPhone } from '../../hooks/useIsPhone';
import { shrinkPhoto, WORK_PIXELS } from '../../utils/photo';
import Modal from '../Modal';
import { Spinner } from '../Brand';
import { CameraIcon } from '../Icons';
import Camera from './Camera';
import ProofPhoto from './ProofPhoto';
import { tr } from '../../utils/language';

let serial = 0;

/**
 * Photos of the work, then "Send" (docs/work-photos.md). Each photo is saved the moment it is taken, so a photo from
 * before the work is still here when the work is done. `before`: only take a photo now, there is nothing to send yet.
 */
export default function SendWork({ task, companyId, before = false, onClose, onSuccess }) {
  const isPhone = useIsPhone();
  const path = `/companies/${companyId}/tasks/${task.id}`;
  const [saved, setSaved] = useState([]);
  const [moving, setMoving] = useState([]); // on their way: { key, url, file, kind, takenAt, inApp, problem }
  const [max, setMax] = useState(5);
  const [note, setNote] = useState('');
  const [sending, setSending] = useState(false);
  const [camera, setCamera] = useState(null); // 'BEFORE' or 'AFTER'
  const opened = useRef(false);
  const urls = useRef([]);
  useEffect(() => () => urls.current.forEach((url) => URL.revokeObjectURL(url)), []);

  const load = useCallback(async () => {
    const { data } = await API.get(`${path}/photos`, { noSaved: true });
    return () => {
      setSaved(data.photos);
      setMax(data.max);
      // On a phone straight to the camera, when there is no photo yet of the kind that is needed.
      const need = before ? 'BEFORE' : 'AFTER';
      const mine = data.photos.filter((p) => !p.shown);
      if (isPhone && !opened.current && mine.length < data.max && !mine.some((p) => p.kind === need && !p.stale)) setCamera(need);
      opened.current = true;
    };
  }, [path, before, isPhone]);
  const { loading, failed, reload } = useLoad(load);

  const own = saved.filter((p) => !p.shown);
  const count = own.length + moving.length;
  const finished = saved.some((p) => p.kind === 'AFTER' && !p.stale);

  const upload = async (item) => {
    setMoving((all) => [...all.filter((m) => m.key !== item.key), { ...item, problem: null }]);
    const form = new FormData();
    form.append('kind', item.kind);
    form.append('inApp', String(item.inApp));
    form.append('age', String(Math.round(performance.now() - item.takenAt)));
    form.append('file', item.file);
    try {
      const { data } = await API.post(`${path}/photos`, form, { headers: { 'Content-Type': 'multipart/form-data' } });
      setSaved((all) => [...all, { ...data.photo, url: item.url }]);
      setMoving((all) => all.filter((m) => m.key !== item.key));
    } catch (err) {
      const problem = err.response?.data?.message || tr('No connection. Try again.');
      setMoving((all) => all.map((m) => (m.key === item.key ? { ...m, problem } : m)));
    }
  };
  const add = async ({ file, kind, takenAt, inApp }) => {
    setCamera(null);
    try {
      const small = inApp ? file : (await shrinkPhoto(file, WORK_PIXELS)).file;
      const url = URL.createObjectURL(small);
      urls.current.push(url);
      upload({ key: (serial += 1), url, file: small, kind, takenAt, inApp });
    } catch (err) {
      toast.error(err.message);
    }
  };
  const remove = async (photo) => {
    setSaved((all) => all.filter((p) => p.id !== photo.id));
    try {
      await API.delete(`${path}/photos/${photo.id}`);
    } catch (err) {
      setSaved((all) => [...all, photo]);
      toast.error(err.response?.data?.message || tr('Could not remove the photo.'));
    }
  };

  const send = async (e) => {
    e.preventDefault();
    setSending(true);
    try {
      const { data } = await API.post(`${path}/verify`, { note: note.trim() });
      navigator.vibrate?.(12);
      toast.success(tr('Sent to your manager to check'));
      onSuccess?.(data.task);
      onClose();
    } catch (err) {
      toast.error(err.response?.data?.message || tr('Could not send this. Please try again.'));
      setSending(false);
    }
  };
  const close = () => { if (saved.length || moving.length) onSuccess?.(); onClose(); };

  const remover = (label, onClick) => (
    <button type="button" onClick={onClick} aria-label={label} className="absolute right-0 top-0 flex h-11 w-11 items-center justify-center text-white"><span className="rounded-full bg-black/70 p-1"><X className="h-4 w-4" /></span></button>
  );
  const chooser = (kind, label) => (
    <label key={kind} className="ws-btn-secondary w-full cursor-pointer focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-fg">
      <Upload className="h-4 w-4" /> {label}
      <input type="file" accept="image/*" className="sr-only" onChange={(e) => { const [file] = e.target.files; if (file) add({ file, kind, takenAt: performance.now(), inApp: false }); e.target.value = ''; }} />
    </label>
  );

  return (
    <>
      <Modal isOpen onClose={close} title={before ? tr('Photos of this work') : tr('Send your work')} maxWidth="max-w-lg">
        <form onSubmit={send} className="space-y-5">
          <p className="text-base font-medium text-fg" tabIndex={-1} data-autofocus style={{ outline: 'none' }}>{task.title}</p>

          {loading ? <div className="skeleton-shimmer aspect-[8/3] w-full" aria-label="Loading" /> : failed ? (
            <button type="button" onClick={() => reload()} className="ws-btn-secondary w-full">{tr('The photos did not load. Try again')}</button>
          ) : count > 0 && (
            <ul className="grid grid-cols-2 gap-3">
              {own.map((p) => (
                <li key={p.id}><ProofPhoto url={p.url} kind={p.kind} takenAt={p.taken_at}>{remover(tr('Remove this photo'), () => remove(p))}</ProofPhoto></li>
              ))}
              {moving.map((m) => (
                <li key={m.key}>
                  <ProofPhoto url={m.url} kind={m.kind}>
                    {m.problem ? remover(tr('Remove this photo'), () => setMoving((all) => all.filter((x) => x.key !== m.key))) : null}
                    <span className="flex min-h-8 items-center gap-2 bg-[#16181c] px-2.5 py-1.5 text-xs text-white">
                      {m.problem ? <button type="button" onClick={() => upload(m)} className="flex min-h-8 items-center gap-1.5 text-left"><RotateCcw className="h-3.5 w-3.5 shrink-0" />{m.problem}</button> : <><Spinner className="w-4" />{tr('Saving')}</>}
                    </span>
                  </ProofPhoto>
                </li>
              ))}
            </ul>
          )}

          {!loading && !failed && (count >= max ? <p className="text-sm text-fg-3">{tr('{n} photos is the most for one task.', { n: max })}</p> : isPhone ? (
            <button type="button" onClick={() => setCamera(before ? 'BEFORE' : 'AFTER')} className="ws-btn-secondary min-h-12 w-full"><CameraIcon className="h-5 w-5" /> {count ? tr('Take another photo') : tr('Take a photo')}</button>
          ) : (
            <div>
              <div className="grid grid-cols-2 gap-3">{chooser('BEFORE', 'Before photo')}{chooser('AFTER', 'After photo')}</div>
              <p className="mt-2 text-xs text-fg-3">Chosen from this computer, so your manager sees &ldquo;Not taken in the app&rdquo;. Use your phone to take it there.</p>
            </div>
          ))}

          {before ? (
            <button type="button" onClick={close} disabled={moving.some((m) => !m.problem)} className="ws-btn-primary min-h-12 w-full">{tr('Done for now')}</button>
          ) : (
            <>
              <label className="block">
                <span className="mb-1.5 block text-xs font-medium text-fg-2">{tr('Note for your manager (optional)')}</span>
                <textarea rows={2} maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} className="ws-input w-full resize-none" />
              </label>
              <button type="submit" disabled={sending || !finished || moving.length > 0} className="ws-btn-primary min-h-12 w-full">
                {sending ? <><Spinner className="w-4" /> {tr('Sending')}</> : tr('Send to my manager')}
              </button>
              <p className="text-center text-xs text-fg-3">{!finished && !moving.length ? saved.some((p) => p.stale) ? tr('Add a new photo first. The old ones were sent back.') : tr('Add a photo of the finished work first.') : tr('Only your manager sees this for now.')}</p>
            </>
          )}
        </form>
      </Modal>
      {camera && <Camera startWith={camera} onPhoto={add} onClose={() => setCamera(null)} />}
    </>
  );
}
