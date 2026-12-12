/** What a list shows when there is nothing in it yet, with the next step if there is one. */
export default function EmptyState({ icon: Icon, title, description, action }) {
  return (
    <div className="px-6 py-12 text-center">
      {Icon && <Icon className="w-9 h-9 text-fg-3 mx-auto mb-3" aria-hidden="true" />}
      <p className="text-sm font-bold text-fg">{title}</p>
      {description && <p className="text-xs text-fg-3 mt-1 max-w-sm mx-auto">{description}</p>}
      {action && <div className="mt-4 flex justify-center">{action}</div>}
    </div>
  );
}
