import { Link, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { needsCompany } from '../utils/sections';
import PageHeader from './PageHeader';
import SetupSteps from './SetupSteps';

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

  return (
    <div className="space-y-6 px-4 py-6 sm:px-6 lg:px-8">
      <PageHeader
        title="Set up your workspace"
        description="Create a company workspace to start, or accept an invitation to join one."
        actions={<Link to="/invites" className="ws-btn-secondary">I have an invitation</Link>}
      />
      <SetupSteps />
    </div>
  );
}
