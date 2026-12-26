import toast from 'react-hot-toast';

/** Says what happened and offers to put it back, in place of asking first. Only for things that can be put back completely. */
export const offerUndo = (text, undo) => toast.success((t) => (
  <span className="flex items-center gap-3">
    {text}
    <button type="button" onClick={() => { toast.dismiss(t.id); undo(); }} className="-my-2 -mr-2 px-2 py-2 font-semibold text-accent-text">Undo</button>
  </span>
), { duration: 6000 });
