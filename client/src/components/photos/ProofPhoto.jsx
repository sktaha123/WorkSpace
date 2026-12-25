import { Clock } from 'lucide-react';
import { locale, tr } from '../../utils/language';

const today = () => new Date().toDateString();
/** "2:32 pm" today, "24 Dec, 2:32 pm" on another day. */
export const takenText = (iso) => {
  const at = new Date(iso);
  const time = at.toLocaleTimeString(locale, { hour: 'numeric', minute: '2-digit' });
  return at.toDateString() === today() ? time : `${at.toLocaleDateString(locale, { day: 'numeric', month: 'short' })}, ${time}`;
};

/** A photo of the work: what it shows, and the time it was taken. `children` sits on top, such as a button. */
export default function ProofPhoto({ url, kind, takenAt, note, onOpen, className = '', children }) {
  const label = kind === 'BEFORE' ? tr('Before') : tr('After');
  const picture = <img src={url} alt={`${label} the work`} className="aspect-[4/3] w-full object-cover" />;
  return (
    <figure className={`relative overflow-hidden rounded-xl bg-surface-2 ${className}`}>
      {onOpen ? <button type="button" onClick={onOpen} aria-label={`View the ${label.toLowerCase()} photo full size`} className="block w-full">{picture}</button> : picture}
      <span className="pointer-events-none absolute left-2 top-2 rounded-md bg-black/70 px-2 py-1 text-xs font-medium text-white">{label}</span>
      {(takenAt || note) && (
        <figcaption className="flex min-h-8 items-center gap-1.5 bg-[#16181c] px-2.5 py-1.5 text-white">
          {takenAt && <><Clock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" /><span className="font-mono text-xs">{takenText(takenAt)}</span></>}
          {note && <span className="min-w-0 text-2xs text-[#f4ab3c]">{note}</span>}
        </figcaption>
      )}
      {children}
    </figure>
  );
}
