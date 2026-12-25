import { useCallback, useState } from 'react';
import toast from 'react-hot-toast';
import API from '../../services/api';
import useLoad from '../../hooks/useLoad';
import Avatar from '../ui/Avatar';
import { ago } from '../../utils/ago';

/** People who used the link and wait for an answer. Nothing when nobody waits. */
export default function JoinRequests({ companyId, onJoined }) {
  const [requests, setRequests] = useState([]);
  const [answering, setAnswering] = useState(null);

  const load = useCallback(async () => {
    const { data } = await API.get(`/companies/${companyId}/join-requests`);
    return () => setRequests(data.requests || []);
  }, [companyId]);
  const { failed, reload } = useLoad(load, ['company']);

  const answer = async (request, accept, name) => {
    setAnswering(request.id);
    try {
      await API.post(`/companies/${companyId}/join-requests/${request.id}`, { accept });
      toast.success(accept ? `${name} is in` : `${name} was declined`);
      setRequests((all) => all.filter((r) => r.id !== request.id));
      if (accept) onJoined();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not save that. Please try again.');
      reload({ quiet: true });
    } finally {
      setAnswering(null);
    }
  };

  if (failed) return <p className="text-sm text-fg-2" role="alert">Could not load who wants to join. <button type="button" onClick={() => reload()} className="font-medium text-fg underline">Try again</button></p>;
  if (!requests.length) return null;
  return (
    <section className="ws-section" aria-labelledby="wants-in">
      <div className="border-b border-line px-4 pb-3 sm:px-5">
        <h2 id="wants-in" className="text-sm font-semibold text-fg">{requests.length === 1 ? '1 person wants to join' : `${requests.length} people want to join`}</h2>
        <p className="mt-0.5 text-xs text-fg-3">They used your link and join as employees. Accept only people you know.</p>
      </div>
      <ul className="divide-y divide-line">
        {requests.map((request) => {
          const name = request.person?.name || request.person?.username || 'Someone';
          return (
            <li key={request.id} className="flex flex-wrap items-center gap-3 px-4 py-4 sm:px-5">
              <Avatar name={name} src={request.person?.avatar_url} size="md" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-fg">{name}</p>
                <p className="truncate text-xs text-fg-3">@{request.person?.username}, asked {ago(request.asked_at)}</p>
              </div>
              <div className="flex gap-2 max-sm:w-full max-sm:pl-12">
                <button type="button" onClick={() => answer(request, false, name)} disabled={answering === request.id} className="ws-btn-secondary max-sm:flex-1" aria-label={`Decline ${name}`}>Decline</button>
                <button type="button" onClick={() => answer(request, true, name)} disabled={answering === request.id} className="ws-btn-primary max-sm:flex-1" aria-label={`Accept ${name}`}>Accept</button>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
