import { useEffect, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { checkAlerts } from '../services/push';
import useSwitchCompany from './useSwitchCompany';

/** Opens what a tapped phone alert is about, in the company it belongs to. src/sw.js sends it here. */
export default function useAlertLinks() {
  const { user, companies } = useAuth();
  const switchCompany = useSwitchCompany();
  const navigate = useNavigate();
  const { pathname, search } = useLocation();

  // A company this person has left is not switched to; the link then opens in the current one.
  const enter = (companyId) => switchCompany(companies.find((m) => m.companies?.id === companyId)?.companies);
  const latest = useRef(enter);
  useEffect(() => { latest.current = enter; });

  useEffect(() => {
    if (!('serviceWorker' in navigator)) return undefined;
    const onMessage = ({ data }) => {
      if (data?.type !== 'open-alert' || !String(data.link).startsWith('/')) return;
      latest.current(data.companyId).then((entered) => { if (entered) navigate(data.link); });
    };
    navigator.serviceWorker.addEventListener('message', onMessage);
    return () => navigator.serviceWorker.removeEventListener('message', onMessage);
  }, [navigate]);

  // Opened from an alert while the app was closed: /tasks?company=<id>, /chat?chat=<id>&company=<id>
  const fromAlert = new URLSearchParams(search).get('company');
  useEffect(() => {
    if (!fromAlert || !user) return;
    const rest = new URLSearchParams(search);
    rest.delete('company');
    latest.current(fromAlert).then(() => navigate({ pathname, search: rest.toString() }, { replace: true }));
  }, [fromAlert, user, pathname, search, navigate]);

  useEffect(() => { if (user?.id) checkAlerts(user.id).catch(() => {}); }, [user?.id]);
}
