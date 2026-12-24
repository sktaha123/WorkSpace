import { useState } from 'react';
import { X } from 'lucide-react';
import usePhoneAlerts from '../../hooks/usePhoneAlerts';

const KEY = 'ws_alerts_prompt';
const wasClosed = () => { try { return localStorage.getItem(KEY) === 'closed'; } catch { return false; } };

/** Offers phone alerts above the conversations, until they are on or the person closes it. The switch stays in Menu. */
export default function AlertsPrompt() {
  const { state, busy, toggle } = usePhoneAlerts();
  const [closed, setClosed] = useState(wasClosed);
  if (closed || !['off', 'install'].includes(state)) return null;
  const close = () => { setClosed(true); try { localStorage.setItem(KEY, 'closed'); } catch { /* private mode */ } };
  return (
    <div className="flex items-center gap-3 border-t border-line py-1 pl-4 pr-1 sm:pl-6">
      <p className="min-w-0 flex-1 py-2 text-xs text-fg-2">
        {state === 'install' ? 'To get alerts for new messages, add Goalstrand to your Home Screen and open it from there.' : 'Get an alert when someone writes to you.'}
      </p>
      {state === 'off' && <button type="button" onClick={toggle} disabled={busy} className="h-11 shrink-0 px-2 text-sm font-medium text-accent-text disabled:opacity-60">Turn on</button>}
      <button type="button" onClick={close} aria-label="Close" className="flex h-11 w-11 shrink-0 items-center justify-center text-fg-3"><X className="h-4 w-4" aria-hidden="true" /></button>
    </div>
  );
}
