import { useState } from 'react';
import { latestFirst } from './taskMeta';

const PAGE = 50;

/** Finished tasks, some at a time. `older`: how many the server kept back, finished more than 30 days ago. */
export default function DoneRows({ tasks, row, as: List = 'div', className, older, onOlder }) {
  const [shown, setShown] = useState(PAGE);
  const more = tasks.length - shown;
  return (
    <>
      <List className={className}>{latestFirst(tasks).slice(0, shown).map(row)}</List>
      {(more > 0 || older > 0) && (
        <button type="button" onClick={() => (more > 0 ? setShown(shown + PAGE) : onOlder())} className="min-h-11 w-full px-4 py-2 text-left text-sm font-medium text-fg-3 hover:text-fg sm:px-5">
          {more > 0 ? `Show ${Math.min(more, PAGE)} more` : 'Show what was finished over 30 days ago'}
        </button>
      )}
    </>
  );
}
