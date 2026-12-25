import EmptyState from './EmptyState';

/** Shown when a screen's data did not arrive, so a connection problem never looks like an empty company. */
export default function LoadFailed({ onRetry }) {
  return (
    <div role="alert" className="py-8">
      <EmptyState
        scene="broken"
        title="This did not load"
        description="Your data is safe. The connection dropped or the server is starting up."
        action={<button type="button" className="ws-btn-primary" onClick={() => onRetry()}>Try again</button>}
      />
    </div>
  );
}
