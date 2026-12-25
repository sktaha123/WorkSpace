import { useId, useState } from 'react';
import Modal from '../Modal';

const MOST = 10;

/** A question for everyone in the chat. There is always one empty choice more, up to ten. */
export default function NewPoll({ onSend, onClose }) {
  const id = useId();
  const [question, setQuestion] = useState('');
  const [options, setOptions] = useState(['', '']);
  const filled = options.map((o) => o.trim()).filter(Boolean);
  const same = new Set(filled.map((o) => o.toLowerCase())).size < filled.length;
  const write = (at, text) => setOptions((now) => {
    const next = now.map((o, i) => (i === at ? text : o));
    return next.every((o) => o.trim()) && next.length < MOST ? [...next, ''] : next;
  });
  const submit = (e) => {
    e.preventDefault();
    if (question.trim() && filled.length > 1 && !same) onSend(question.trim(), filled);
  };
  return (
    <Modal isOpen onClose={onClose} title="New poll" maxWidth="max-w-md">
      <form onSubmit={submit} className="space-y-4">
        <div>
          <label htmlFor={id} className="mb-1.5 block text-sm font-medium text-fg">Question</label>
          <input id={id} data-autofocus className="ws-input" value={question} onChange={(e) => setQuestion(e.target.value)} maxLength={300} placeholder="Who can work on Sunday?" autoComplete="off" />
        </div>
        <fieldset className="space-y-2">
          <legend className="mb-1.5 text-sm font-medium text-fg">Choices</legend>
          {options.map((option, i) => <input key={i} aria-label={`Choice ${i + 1}`} className="ws-input" value={option} onChange={(e) => write(i, e.target.value)} maxLength={100} placeholder={i === 0 ? 'I can' : i === 1 ? 'I cannot' : 'Another choice'} autoComplete="off" />)}
        </fieldset>
        <p role={same ? 'alert' : undefined} className={`text-sm ${same ? 'text-bad' : 'text-fg-3'}`}>{same ? 'Two choices are the same.' : 'Each person chooses one. Everyone in the chat can see who chose what.'}</p>
        <button type="submit" disabled={!question.trim() || filled.length < 2 || same} className="ws-btn-primary min-h-11 w-full">Send poll</button>
      </form>
    </Modal>
  );
}
