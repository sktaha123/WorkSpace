import Scene from './ui/Scene';

/** What a screen shows when there is nothing in it: a small drawing, what goes here, and the next step if there is one. */
export default function EmptyState({ scene, title, description, action, small = false }) {
  return (
    <div className={`px-6 text-center ${small ? 'pb-6 pt-4' : 'py-10'}`}>
      {scene && <Scene name={scene} className={`mx-auto ${small ? 'mb-1 h-20 w-[7.25rem]' : 'mb-4 h-28 w-40'}`} />}
      <p className={small ? 'text-sm text-fg-2' : 'text-base font-semibold text-fg'}>{title}</p>
      {description && <p className="mx-auto mt-1 max-w-sm text-sm text-fg-3">{description}</p>}
      {action && <div className="mt-5 flex justify-center">{action}</div>}
    </div>
  );
}
