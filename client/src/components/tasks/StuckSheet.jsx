import { useState } from 'react';
import { ChevronRight } from 'lucide-react';
import Modal from '../Modal';
import { STUCK_REASONS } from '../../utils/stuck';

const ROW = 'flex min-h-[54px] w-full items-center justify-between gap-3 px-5 text-left text-base text-fg transition-colors hover:bg-surface-2 active:bg-surface-2 disabled:opacity-50';

/** "What is stopping you?" One tap sends it; only "Something else" asks for words. */
export default function StuckSheet({ task, busy, onSend, onClose }) {
  const [writing, setWriting] = useState(false);
  const [note, setNote] = useState('');
  const send = async (reason, words) => { if (await onSend(task, reason, words)) onClose(); };

  return (
    <Modal isOpen onClose={onClose} title="What is stopping you?">
      {writing ? (
        <form onSubmit={(e) => { e.preventDefault(); send('OTHER', note.trim()); }} className="space-y-4">
          <label className="block">
            <span className="mb-1.5 block text-xs font-medium text-fg-2">In a few words</span>
            <textarea rows={3} maxLength={200} value={note} onChange={(e) => setNote(e.target.value)} className="ws-input w-full resize-none" data-autofocus autoFocus />
          </label>
          <button type="submit" disabled={busy || !note.trim()} className="ws-btn-primary w-full">Tell my manager</button>
        </form>
      ) : (
        <>
          <ul className="-mx-5 -mt-3 divide-y divide-line border-b border-line">
            {STUCK_REASONS.map(({ id, label }) => (
              <li key={id}><button type="button" disabled={busy} onClick={() => send(id)} className={ROW}>{label}</button></li>
            ))}
            <li><button type="button" disabled={busy} onClick={() => setWriting(true)} className={ROW}>Something else <ChevronRight className="h-4 w-4 shrink-0 text-fg-3" aria-hidden="true" /></button></li>
          </ul>
          <p className="mt-4 text-sm text-fg-3">Your manager is told straight away. The task stays yours.</p>
        </>
      )}
    </Modal>
  );
}
