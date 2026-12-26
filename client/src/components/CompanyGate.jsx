import { useCallback, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import API from '../services/api';
import useLoad from '../hooks/useLoad';
import { RouteSkeleton } from './SkeletonLoader';
import { useAuth } from '../context/AuthContext';
import { needsCompany } from '../utils/sections';
import PageHeader from './PageHeader';
import SetupSteps from './SetupSteps';
import ClosedCompanies from './account/ClosedCompanies';

/** Asked to join with a link: say who they wait for. LiveProvider opens the company when they are accepted. */
function NoCompany() {
  const { closedCompanies } = useAuth();
  const [waiting, setWaiting] = useState([]);
  const load = useCallback(async () => {
    const { data } = await API.get('/join/mine');
    return () => setWaiting(data.requests || []);
  }, []);
  const { loading } = useLoad(load, ['notifications']); // when it fails, the usual setup is still right
  if (loading) return <RouteSkeleton />;

  if (waiting.length) {
    return (
      <div className="mx-auto max-w-md px-5 py-16">
        <h1 className="font-display text-3xl font-medium tracking-tight text-fg">Waiting for {waiting.map((r) => r.company).join(' and ')}</h1>
        <p className="mt-3 text-base text-fg-2">Your request was sent. When someone there accepts you, your work opens here.</p>
        <p className="mt-8 text-sm text-fg-3">
          Not joining a company? <Link to="/companies/new" className="font-medium text-fg-2 underline underline-offset-4 hover:text-fg">Create your own</Link>
        </p>
      </div>
    );
  }
  return (
    <div className="space-y-6 px-4 py-6 sm:px-6 lg:px-8">
      <PageHeader
        title="Welcome to Goalstrand"
        description="A few small steps and your team can start."
        actions={<Link to="/invites" className="ws-btn-secondary">I have an invitation</Link>}
      />
      {closedCompanies.length > 0 && <div className="ws-section divide-y divide-line"><ClosedCompanies /></div>}
      <SetupSteps />
    </div>
  );
}

/**
 * Company screens cannot load without a company (they used to show placeholders forever).
 * A new account gets the workspace setup instead. A failed load says so and offers a retry.
 */
export default function CompanyGate({ children }) {
  const { activeCompany, profileError, refreshProfile } = useAuth();
  const { pathname } = useLocation();

  if (activeCompany || !needsCompany(pathname)) return children;

  if (profileError) {
    return (
      <div className="mx-auto max-w-md px-4 py-16 text-center" role="alert">
        <h1 className="font-display font-medium text-2xl tracking-tight text-fg">Your workspace did not load</h1>
        <p className="mt-1.5 text-sm text-fg-3">The server may be starting up. Try again in a few seconds.</p>
        <button type="button" className="ws-btn-primary mt-5" onClick={() => refreshProfile()}>Try again</button>
      </div>
    );
  }

  return <NoCompany />;
}
