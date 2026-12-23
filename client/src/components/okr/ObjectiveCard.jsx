import { GoalsIcon } from '../Icons';

/** What the goal screens show when there is nothing yet, with the next step if there is one. */
export function EmptyState({ title, body, children }) {
  return (
    <div className="ws-section mx-auto max-w-lg px-8 py-12 text-center">
      <GoalsIcon className="mx-auto mb-3 h-8 w-8 text-fg-3" />
      <h3 className="text-base font-semibold text-fg">{title}</h3>
      <p className="mx-auto mb-5 mt-1.5 max-w-sm text-sm text-fg-3">{body}</p>
      {children}
    </div>
  );
}
