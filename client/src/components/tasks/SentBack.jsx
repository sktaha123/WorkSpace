import { ago } from '../../utils/ago';

/** Why work came back, on the task itself, so that nobody has to look for the alert. */
export default function SentBack({ task, className = '' }) {
  if (task.verification_status !== 'REJECTED' || !['TODO', 'IN_PROGRESS'].includes(task.status)) return null;
  const { reason, by, at } = task.sent_back || {};
  return (
    <div className={`border-l-2 border-bad pl-3 ${className}`}>
      <p className="text-sm text-bad">Sent back{by ? ` by ${by}` : ''}{at ? `, ${ago(at)}` : ''}</p>
      {reason && <p className="mt-0.5 whitespace-pre-line break-words text-sm text-fg">{reason}</p>}
    </div>
  );
}
