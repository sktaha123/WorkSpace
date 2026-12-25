import usePhoneAlerts from '../../hooks/usePhoneAlerts';
import SwitchRow from './SwitchRow';
import { tr } from '../../utils/language';

const ABOUT = tr('Messages, tasks and leave.');
const HINT = {
  install: tr('Add Goalstrand to your Home Screen first, then open it from there and switch alerts on.'),
  blocked: tr('Alerts are blocked for this app in your phone settings.'),
  off: ABOUT,
  on: ABOUT,
};

/** The switch for alerts on this phone. Shows nothing while the server does not offer them. */
export default function AlertsRow() {
  const { state, busy, toggle } = usePhoneAlerts();
  if (state === 'none') return null;
  return <SwitchRow label={tr('Alerts on this phone')} hint={HINT[state]} on={state === 'on'} busy={busy} onToggle={['on', 'off'].includes(state) ? toggle : undefined} />;
}
