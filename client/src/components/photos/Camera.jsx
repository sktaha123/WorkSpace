import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { X, Zap, ZapOff } from 'lucide-react';
import { CameraIcon } from '../Icons';
import { Spinner } from '../Brand';
import { frameToPhoto } from '../../utils/photo';
import { locale, tr } from '../../utils/language';

const KINDS = [['BEFORE', tr('Before')], ['AFTER', tr('After')]];
const stamp = () => new Date().toLocaleString(locale, { day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit' });

/**
 * The camera inside the app, so that a photo is new when it arrives. onPhoto({ file, kind, takenAt, inApp }), where
 * `takenAt` counts from performance.now(): changing the phone's clock does not move it. Where the camera cannot be
 * used, the phone's own camera is offered and the photo is marked as such. `single`: not a before or after photo of a task.
 */
export default function Camera({ startWith = 'AFTER', single = false, onPhoto, onClose }) {
  const video = useRef(null);
  const track = useRef(null);
  const closer = useRef(onClose);
  const [state, setState] = useState('opening'); // opening, ready, blocked
  const [kind, setKind] = useState(startWith);
  const [light, setLight] = useState(null); // null: this phone has none
  const [clock, setClock] = useState(stamp);
  const [flash, setFlash] = useState(false);

  useEffect(() => { closer.current = onClose; });

  useEffect(() => {
    let stream; let gone = false;
    const stop = () => stream?.getTracks().forEach((t) => t.stop());
    (async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1440 } } });
        if (gone) { stop(); return; }
        [track.current] = stream.getVideoTracks();
        video.current.srcObject = stream;
        await video.current.play();
        if (track.current.getCapabilities?.().torch) setLight(false);
        setState('ready');
      } catch (err) {
        if (!gone) { console.error('Camera:', err); setState('blocked'); }
      }
    })();
    const timer = setInterval(() => setClock(stamp()), 5000);
    const onKey = (e) => { if (e.key === 'Escape') { e.stopPropagation(); closer.current(); } };
    window.addEventListener('keydown', onKey, true);
    return () => { gone = true; stop(); clearInterval(timer); window.removeEventListener('keydown', onKey, true); };
  }, []);

  const shoot = async () => {
    if (flash) return;
    setFlash(true);
    navigator.vibrate?.(12);
    const takenAt = performance.now();
    try {
      const file = await frameToPhoto(video.current);
      onPhoto({ file, kind, takenAt, inApp: true });
    } catch (err) {
      console.error('Photo:', err);
      setFlash(false);
      setState('blocked');
    }
  };
  const toggleLight = async () => {
    try {
      await track.current.applyConstraints({ advanced: [{ torch: !light }] });
      setLight(!light);
    } catch { setLight(null); }
  };

  return createPortal(
    <div role="dialog" aria-modal="true" aria-label={tr('Take a photo')} className="ws-dark fixed inset-0 z-[70] flex flex-col bg-black text-fg" style={{ paddingTop: 'env(safe-area-inset-top)', paddingBottom: 'env(safe-area-inset-bottom)' }}>
      <div className="flex h-14 shrink-0 items-center justify-between px-2">
        <button type="button" autoFocus onClick={onClose} aria-label={tr('Close the camera')} className="flex h-11 w-11 items-center justify-center"><X className="h-6 w-6" /></button>
        <p className="font-mono text-xs text-fg-2">{clock}</p>
        {light === null ? <span className="h-11 w-11" /> : (
          <button type="button" onClick={toggleLight} aria-pressed={light} aria-label={tr('Camera light')} className="flex h-11 w-11 items-center justify-center">{light ? <Zap className="h-5 w-5 fill-current" /> : <ZapOff className="h-5 w-5" />}</button>
        )}
      </div>

      <div className="relative min-h-0 flex-1 overflow-hidden">
        <video ref={video} playsInline muted className={`h-full w-full object-cover ${state === 'ready' ? '' : 'invisible'}`} />
        {flash && <div className="absolute inset-0 animate-fade-in bg-black/60" />}
        {state === 'opening' && <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 text-sm text-fg-2"><Spinner className="w-7" />{tr('Opening the camera. Tap Allow if your phone asks.')}</div>}
        {state === 'blocked' && (
          <div role="alert" className="absolute inset-0 flex flex-col items-center justify-center px-8 text-center">
            <p className="text-lg font-semibold">{tr('The camera did not open')}</p>
            <p className="mt-2 max-w-xs text-sm text-fg-2">{tr("Allow the camera for this site in your browser settings, then try again. Until then you can use your phone's camera. Your manager sees that it was not taken in the app.")}</p>
            <label className="ws-btn-secondary mt-6 min-h-12 cursor-pointer focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-fg">
              <CameraIcon className="h-5 w-5" /> {tr("Use my phone's camera")}
              <input type="file" accept="image/*" capture="environment" className="sr-only" onChange={(e) => { const [file] = e.target.files; if (file) onPhoto({ file, kind, takenAt: performance.now(), inApp: false }); }} />
            </label>
          </div>
        )}
      </div>

      <div className="shrink-0 px-6 pb-6 pt-4">
        {!single && <div role="group" aria-label={tr('When is this photo from?')} className="mx-auto flex w-60 rounded-full bg-surface-2 p-1">
          {KINDS.map(([id, label]) => (
            <button key={id} type="button" aria-pressed={kind === id} onClick={() => setKind(id)} className={`h-10 flex-1 rounded-full text-sm font-medium transition-colors ${kind === id ? 'bg-fg text-canvas' : 'text-fg-2'}`}>{label}</button>
          ))}
        </div>}
        <button type="button" onClick={shoot} disabled={state !== 'ready' || flash} aria-label={single ? tr('Take the photo') : tr(kind === 'BEFORE' ? 'Take the before photo' : 'Take the after photo')} className="mx-auto mt-5 flex h-[76px] w-[76px] items-center justify-center rounded-full border-4 border-fg transition-transform active:scale-95 disabled:opacity-30">
          <span className="h-[58px] w-[58px] rounded-full bg-accent" />
        </button>
      </div>
    </div>,
    document.body,
  );
}
