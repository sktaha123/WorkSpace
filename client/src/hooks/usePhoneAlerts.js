import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { useAuth } from '../context/AuthContext';
import { alertsState, turnOffAlerts, turnOnAlerts } from '../services/push';
import { tr } from '../utils/language';

/** Alerts on this phone: { state, busy, toggle }. `state` as in services/push.js; 'none' until it is known. */
export default function usePhoneAlerts() {
  const { user } = useAuth();
  const [alerts, setAlerts] = useState({ state: 'none' });
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;
    alertsState().then((next) => { if (!cancelled) setAlerts(next); }).catch(() => {});
    return () => { cancelled = true; };
  }, []);

  const toggle = async () => {
    setBusy(true);
    try {
      const state = alerts.state === 'on' ? (await turnOffAlerts(), 'off') : await turnOnAlerts(alerts.key, user.id);
      setAlerts((prev) => ({ ...prev, state }));
    } catch (err) {
      console.error('Alerts:', err);
      toast.error(tr('Could not turn on alerts. Try again.'));
    } finally {
      setBusy(false);
    }
  };
  return { state: alerts.state, busy, toggle };
}
