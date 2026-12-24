import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { useAuth } from '../../context/AuthContext';
import { alertsState, turnOffAlerts, turnOnAlerts } from '../../services/push';

const HINT = {
  install: 'Add Goalstrand to your Home Screen first, then open it from there and switch alerts on.',
  blocked: 'Alerts are blocked for this app in your phone settings.',
  off: 'New tasks, work sent back and leave decisions.',
  on: 'New tasks, work sent back and leave decisions.',
};

/** The switch for alerts on this phone. Shows nothing while the server does not offer them. */
export default function AlertsRow() {
  const { user } = useAuth();
  const [alerts, setAlerts] = useState({ state: 'none' });
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;
    alertsState().then((next) => { if (!cancelled) setAlerts(next); }).catch(() => {});
    return () => { cancelled = true; };
  }, []);

  if (alerts.state === 'none') return null;
  const on = alerts.state === 'on';

  const toggle = async () => {
    setBusy(true);
    try {
      const state = on ? (await turnOffAlerts(), 'off') : await turnOnAlerts(alerts.key, user.id);
      setAlerts((prev) => ({ ...prev, state }));
    } catch (err) {
      console.error('Alerts:', err);
      toast.error('Could not turn on alerts. Try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <li className="flex min-h-[60px] items-center justify-between gap-4 px-4 py-2.5 sm:px-6">
      <span className="min-w-0">
        <span id="alerts-label" className="block text-sm text-fg">Alerts on this phone</span>
        <span className="block text-xs text-fg-3">{HINT[alerts.state]}</span>
      </span>
      {['on', 'off'].includes(alerts.state) && (
        <button type="button" role="switch" aria-checked={on} aria-labelledby="alerts-label" disabled={busy} onClick={toggle} className={`h-7 w-12 shrink-0 rounded-full p-1 transition-colors disabled:opacity-60 ${on ? 'bg-accent' : 'bg-surface-3'}`}>
          <span className={`block h-5 w-5 rounded-full transition-transform ${on ? 'translate-x-5 bg-accent-fg' : 'bg-white'}`} />
        </button>
      )}
    </li>
  );
}
