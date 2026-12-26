import { Check } from 'lucide-react';

const MARKS = { IN_PROGRESS: 'text-transparent bg-[linear-gradient(0deg,var(--ws-ok)_50%,transparent_50%)] shadow-[inset_0_0_0_2px_var(--ws-ok)]', REVIEW: 'bg-ok-soft text-ok shadow-[inset_0_0_0_2px_var(--ws-ok)]', COMPLETED: 'bg-ok text-surface' };
/** How far a task is, as the box in front of it: empty, half full, waiting for a yes, ticked. */
const Mark = ({ status }) => <span aria-hidden="true" className={`grid h-6 w-6 shrink-0 place-items-center rounded-[6px] ${MARKS[status] || 'text-transparent shadow-[inset_0_0_0_2px_var(--ws-line-strong)]'}`}><Check className="h-4 w-4" strokeWidth={3} /></span>;

export default Mark;
