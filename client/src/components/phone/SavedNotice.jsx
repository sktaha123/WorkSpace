import { useSyncExternalStore } from 'react';
import { savedSince, subscribeSaved } from '../../services/savedData';

const when = (time) => {
  const date = new Date(time);
  const clock = date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  return date.toDateString() === new Date().toDateString() ? clock : `${date.toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}, ${clock}`;
};

/** Phones: says that the screen shows data kept on the device, and from when. `atTop`: nothing above it. */
export default function SavedNotice({ atTop }) {
  const since = useSyncExternalStore(subscribeSaved, savedSince);
  return (
    <div role="status">
      {since && (
        <p className={`animate-fade-in border-b border-line bg-surface-2 px-4 py-2 text-center text-xs text-fg-2 ${atTop ? 'pt-[calc(env(safe-area-inset-top)+0.5rem)]' : ''}`}>
          {navigator.onLine ? 'Connecting.' : 'No connection.'} Showing what was saved at {when(since)}.
        </p>
      )}
    </div>
  );
}
