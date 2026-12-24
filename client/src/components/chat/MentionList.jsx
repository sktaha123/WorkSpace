import { useEffect, useRef } from 'react';
import Avatar from '../ui/Avatar';
import { MENTION_LIST, mentionOption } from '../../utils/mentions';

/** The people to choose from after typing "@", above the message field. */
export default function MentionList({ people, active, onPick }) {
  const current = useRef(null);
  useEffect(() => { current.current?.scrollIntoView({ block: 'nearest' }); }, [active, people.length]);
  if (!people.length) return null;
  return (
    <ul id={MENTION_LIST} role="listbox" aria-label="Mention someone" data-lenis-prevent className="scrollbar-thin absolute inset-x-0 bottom-full z-10 mb-2 max-h-60 overflow-y-auto overscroll-contain rounded-xl border border-line-strong bg-surface py-1 shadow-pop sm:max-w-sm">
      {people.map((person, i) => (
        <li
          key={person.id}
          id={mentionOption(person)}
          ref={i === active ? current : null}
          role="option"
          aria-selected={i === active}
          onMouseDown={(e) => e.preventDefault()} // the field keeps the cursor, and the phone its keyboard
          onClick={() => onPick(person)}
          className={`flex min-h-12 cursor-pointer items-center gap-3 px-3 active:bg-surface-2 sm:min-h-10 ${i === active ? 'bg-surface-2' : 'hover:bg-surface-2/60'}`}
        >
          <Avatar name={person.name} src={person.avatar_url} size="sm" />
          <span className="min-w-0 flex-1 truncate text-sm text-fg">{person.name}</span>
          {person.username && <span className="max-w-[40%] truncate text-xs text-fg-3">@{person.username}</span>}
        </li>
      ))}
    </ul>
  );
}
