import Scene from '../ui/Scene';

/** What the goal screens show when there is nothing yet, with the next step if there is one. */
export function EmptyState({ title, body, children }) {
  return (
    <div className="ws-section mx-auto max-w-lg px-8 py-12 text-center">
      <Scene name="goals" className="mx-auto mb-4 h-28 w-40" />
      <h3 className="text-base font-semibold text-fg">{title}</h3>
      <p className="mx-auto mb-5 mt-1.5 max-w-sm text-sm text-fg-3">{body}</p>
      {children}
    </div>
  );
}
