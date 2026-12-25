import { useState } from 'react';
import { ChevronRight, FileText, Pin } from 'lucide-react';
import Modal from '../Modal';
import { Words } from './Message';
import { messageText, shortTime } from '../../utils/chat';

const isPhoto = (message) => Boolean(message.file_url && message.file_meta?.type?.startsWith('image/'));

/** What is pinned, under the name of the chat: the newest in one line, and all of them in full after a tap. */
export default function Pinned({ pins, me, mayPin, onGo, onUnpin }) {
  const [open, setOpen] = useState(false);
  if (!pins.length) return null;
  const nameOf = (person) => (person.id === me ? 'you' : person.name || 'Team member');
  const action = 'min-h-11 text-sm font-medium';
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="flex min-h-11 w-full shrink-0 items-center gap-2.5 border-b border-line bg-surface px-4 text-left hover:bg-surface-2 active:bg-surface-2">
        <Pin className="h-4 w-4 shrink-0 text-fg-3" aria-hidden="true" />
        <span className="sr-only">Pinned: </span>
        <span className="min-w-0 flex-1 truncate text-sm text-fg-2">{messageText(pins[0])}</span>
        {pins.length > 1 && <span className="shrink-0 text-xs text-fg-3">{pins.length} pinned</span>}
        <ChevronRight className="h-4 w-4 shrink-0 text-fg-3" aria-hidden="true" />
      </button>
      <Modal isOpen={open} onClose={() => setOpen(false)} title="Pinned messages">
        <ul className="-my-1 divide-y divide-line">
          {pins.map((message) => (
            <li key={message.id} className="py-3">
              <p className="flex items-baseline gap-2">
                <span className="min-w-0 truncate text-sm font-semibold text-fg">{message.sender_id === me ? 'You' : message.sender.name}</span>
                <span className="shrink-0 font-mono text-2xs text-fg-3">{shortTime(message.created_at)}</span>
              </p>
              {isPhoto(message) && <img src={message.file_meta.preview || message.file_url} alt="" loading="lazy" className="my-1.5 max-h-40 rounded-xl bg-surface-2" />}
              {!isPhoto(message) && message.file_name && <p className="my-1 flex items-center gap-2 text-sm text-fg-2"><FileText className="h-4 w-4 shrink-0 text-fg-3" aria-hidden="true" />{message.file_name}</p>}
              {message.content && <p className="select-text whitespace-pre-wrap break-words text-sm leading-relaxed text-fg-2"><Words msg={message} me={me} /></p>}
              <div className="mt-1 flex items-center gap-5">
                <button type="button" onClick={() => { setOpen(false); onGo(message); }} className={`${action} text-accent-text`}>Show in chat</button>
                {mayPin && <button type="button" onClick={() => { if (pins.length === 1) setOpen(false); onUnpin(message); }} className={`${action} text-fg-2 hover:text-fg`}>Unpin</button>}
                <span className="ml-auto min-w-0 truncate text-xs text-fg-3">Pinned by {nameOf(message.pinned_by)}</span>
              </div>
            </li>
          ))}
        </ul>
      </Modal>
    </>
  );
}
