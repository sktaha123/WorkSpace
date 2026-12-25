import { useState } from 'react';
import { Check } from 'lucide-react';

/** A question with its choices. A tap votes, another changes it, the same one takes it back. `onVote` is null until it was sent. */
export default function PollCard({ question, poll, me, nameOf, onVote }) {
  const [names, setNames] = useState(false);
  const votes = poll.votes || [];
  const mine = votes.find((v) => v.user_id === me)?.option;
  return (
    <div className="w-72 max-w-full px-2 py-2">
      <p className="whitespace-pre-wrap break-words text-sm font-medium leading-snug text-fg">{question}</p>
      <ul className="mt-2 space-y-1">
        {poll.options.map((option, i) => {
          const chosen = votes.filter((v) => v.option === i);
          const share = votes.length ? (chosen.length / votes.length) * 100 : 0;
          return (
            <li key={i}>
              <button type="button" disabled={!onVote} aria-pressed={mine === i} onClick={() => onVote(mine === i ? null : i)} className="block min-h-11 w-full py-1.5 text-left">
                <span className="flex items-start gap-2 text-sm text-fg">
                  <span className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border ${mine === i ? 'border-accent bg-accent text-accent-fg' : 'border-fg-3'}`}>{mine === i && <Check className="h-3 w-3" aria-hidden="true" />}</span>
                  <span className="min-w-0 flex-1 break-words leading-snug">{option}</span>
                  <span className="shrink-0 font-mono text-xs leading-5 text-fg-2">{chosen.length}<span className="sr-only"> {chosen.length === 1 ? 'vote' : 'votes'}</span></span>
                </span>
                <span className="ml-6 mt-1.5 block h-1 overflow-hidden rounded-full bg-fg/10"><span className="block h-full rounded-full bg-fg-2 transition-[width] duration-300" style={{ width: `${share}%` }} /></span>
              </button>
              {names && chosen.length > 0 && <p className="mb-1 ml-6 break-words text-xs text-fg-2">{chosen.map((v) => (v.user_id === me ? 'You' : nameOf(v.user_id))).join(', ')}</p>}
            </li>
          );
        })}
      </ul>
      {votes.length > 0
        ? <button type="button" onClick={() => setNames(!names)} aria-expanded={names} className="mt-1 min-h-9 text-xs font-medium text-fg-2 hover:text-fg">{names ? 'Hide names' : `${votes.length} ${votes.length === 1 ? 'vote' : 'votes'}, see who`}</button>
        : <p className="mt-1 py-2 text-xs text-fg-2">No votes yet</p>}
    </div>
  );
}
