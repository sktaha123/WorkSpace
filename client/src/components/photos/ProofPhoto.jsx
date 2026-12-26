import { Clock } from 'lucide-react';

const today = () => new Date().toDateString();
/** "2:32 pm" today, "24 Dec, 2:32 pm" on another day. */
export const takenText = (iso) => {
  const at = new Date(iso);
  const time = at.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
  return at.toDateString() === today() ? time : `${at.toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}, ${time}`;
};

/** A photo of the work: what it shows, and the time it was taken. Without a `kind` it is simply the finished work. `children` sits on top, such as a button. */
export default function ProofPhoto({ url, kind, takenAt, note, onOpen, className = '', children }) {
  const label = kind === 'BEFORE' ? 'Before' : kind && 'After';
  const picture = <img src={url} alt={label ? `${label} the work` : 'The finished work'} className="aspect-[4/3] w-full object-cover" />;
  return (
    <figure className={`relative overflow-hidden rounded-xl bg-surface-2 ${className}`}>
      {onOpen ? <button type="button" onClick={onOpen} aria-label={`View the ${label ? `${label.toLowerCase()} ` : ''}photo full size`} className="block w-full">{picture}</button> : picture}
      {label && <span className="pointer-events-none absolute left-2 top-2 rounded-md bg-black/70 px-2 py-1 text-xs font-medium text-white">{label}</span>}
      {(takenAt || note) && (
        <figcaption className="flex min-h-8 items-center gap-1.5 bg-[#16181c] px-2.5 py-1.5 text-white">
          {takenAt && <><Clock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" /><span className="tabular-nums text-xs">{takenText(takenAt)}</span></>}
          {note && <span className="min-w-0 text-2xs text-[#f4ab3c]">{note}</span>}
        </figcaption>
      )}
      {children}
    </figure>
  );
}
