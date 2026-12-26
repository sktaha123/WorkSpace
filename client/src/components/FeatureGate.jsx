import { Link, Outlet } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { usePermissions } from '../hooks/usePermissions';
import useFeatures from '../hooks/useFeatures';
import useSetup from '../hooks/useSetup';
import { FEATURES } from '../utils/levels';
import { Spinner } from './Brand';

function TurnedOff({ feature }) {
  const { activeCompany } = useAuth();
  const { isOwner, isSuperAdmin } = usePermissions();
  const { save, saving } = useSetup();
  const { id, name, text } = FEATURES.find((f) => f.id === feature);
  const owner = isOwner || isSuperAdmin;
  return (
    <div className="mx-auto max-w-md px-5 py-16">
      <h1 className="text-3xl font-medium leading-[1.1] tracking-[-0.04em] text-fg">{name} are turned off</h1>
      <p className="mt-3 text-base text-fg-2">{text} {activeCompany.name} works without this for now. Anything already saved here is kept.</p>
      <div className="mt-6 flex flex-wrap gap-3">
        {owner && (
          <button type="button" disabled={saving} className="ws-btn-primary max-lg:min-h-12" onClick={() => save({ extraFeatures: [...(activeCompany.extra_features || []), id] }, `${name} turned on`)}>
            {saving ? <Spinner className="w-4" /> : `Turn on ${name}`}
          </button>
        )}
        <Link to="/dashboard" className="ws-btn-secondary max-lg:min-h-12">Back to Home</Link>
      </div>
      {!owner && <p className="mt-6 text-sm text-fg-3">The owner of the company can turn it on in Settings.</p>}
    </div>
  );
}

/** Around the routes of one feature: a saved link to a screen the company turned off says so, and the Owner can turn it on. */
export default function FeatureGate({ feature }) {
  const { activeCompany } = useAuth();
  const has = useFeatures();
  return !activeCompany || has(feature) ? <Outlet /> : <TurnedOff feature={feature} />;
}
