import { FileText, X } from 'lucide-react';
import { Spinner } from '../Brand';
import { fileSize } from '../../utils/files';

/** What will go with the next message, above the field. */
export default function ChosenFiles({ items, onDrop }) {
  if (!items.length) return null;
  return (
    <ul data-unsent className="scrollbar-thin flex gap-2 overflow-x-auto px-3 pt-3" aria-label="Files to send">
      {items.map(({ id, name, ready }) => (
        <li key={id} className="relative shrink-0">
          {ready?.photo || !ready
            ? (
              <span className="flex h-16 w-16 items-center justify-center overflow-hidden rounded-[14px] bg-surface-2">
                {ready ? <img src={ready.url} alt="Photo to send" className="h-full w-full object-cover" /> : <Spinner className="w-4" />}
              </span>
            ) : (
              <span className="flex h-16 w-48 items-center gap-2.5 rounded-[14px] bg-surface-2 pl-3 pr-9">
                <FileText className="h-5 w-5 shrink-0 text-fg-3" aria-hidden="true" />
                <span className="min-w-0"><span className="block truncate text-xs font-medium text-fg">{name}</span><span className="block text-2xs text-fg-3">{fileSize(ready.file.size)}</span></span>
              </span>
            )}
          <button type="button" onClick={() => onDrop(id)} aria-label={`Remove ${ready?.photo ? 'photo' : name}`} className="absolute right-0 top-0 flex h-8 w-8 items-start justify-end p-1">
            <span className="rounded-full bg-black/60 p-0.5 text-white"><X className="h-3.5 w-3.5" aria-hidden="true" /></span>
          </button>
        </li>
      ))}
    </ul>
  );
}
