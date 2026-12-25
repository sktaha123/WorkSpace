import { useState } from 'react';
import { ChevronRight } from 'lucide-react';
import Modal from '../Modal';
import { WriteIcon } from '../Icons';
import { STUCK_REASONS } from '../../utils/stuck';
import { tr } from '../../utils/language';

const ROW = 'flex min-h-[60px] w-full items-center gap-4 px-5 text-left text-base text-fg transition-colors hover:bg-surface-2 active:bg-surface-2 disabled:opacity-50';

const PICTURE = 'h-7 w-7 shrink-0 text-fg-2 [--ws-ic-thread:var(--ws-strand-a)]';

/** "What is stopping you?" One tap sends it; only "Something else" asks for words. */
export default function StuckSheet({ task, busy, onSend, onClose }) {
  const [writing, setWriting] = useState(false);
  const [note, setNote] = useState('');
  const send = async (reason, words) => { if (await onSend(task, reason, words)) onClose(); };

  return (
    <Modal isOpen onClose={onClose} title={tr('What is stopping you?')}>
      {writing ? (
        <form onSubmit={(e) => { e.preventDefault(); send('OTHER', note.trim()); }} className="space-y-4">
          <label className="block">
            <span className="mb-1.5 block text-xs font-medium text-fg-2">{tr('In a few words')}</span>
            <textarea rows={3} maxLength={200} value={note} onChange={(e) => setNote(e.target.value)} className="ws-input w-full resize-none" data-autofocus autoFocus />
          </label>
          <button type="submit" disabled={busy || !note.trim()} className="ws-btn-primary w-full">{tr('Tell my manager')}</button>
        </form>
      ) : (
        <>
          <ul className="-mx-5 -mt-3 divide-y divide-line border-b border-line">
            {STUCK_REASONS.map(({ id, label, icon: Icon }) => (
              <li key={id}><button type="button" disabled={busy} onClick={() => send(id)} className={ROW}><Icon className={PICTURE} />{label}</button></li>
            ))}
            <li><button type="button" disabled={busy} onClick={() => setWriting(true)} className={ROW}><WriteIcon className={PICTURE} />{tr('Something else')} <ChevronRight className="ml-auto h-4 w-4 shrink-0 text-fg-3" aria-hidden="true" /></button></li>
          </ul>
          <p className="mt-4 text-sm text-fg-3">{tr('Your manager is told straight away. The task stays yours.')}</p>
        </>
      )}
    </Modal>
  );
}
