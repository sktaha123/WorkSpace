import { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { Link, useNavigate } from 'react-router-dom';
import API from '../services/api';
import PageHeader from '../components/PageHeader';
import toast from 'react-hot-toast';
import useUnsaved from '../hooks/useUnsaved';
import { Spinner } from '../components/Brand';
import HowItGoes from '../components/HowItGoes';
import ClosedCompanies from '../components/account/ClosedCompanies';
import ChoiceList from '../components/ui/ChoiceList';
import { BUSINESSES, FEATURES, LEVELS, startingSetup, TEAM_SIZES, WORKPLACES } from '../utils/levels';

const EMPTY = { name: '', description: '', website: '', industry: '', size: '', business: '', workplace: '' };
const LABEL = 'mb-1.5 block text-xs font-medium text-fg-2';

/** A name and two questions. The answers choose what the company starts with (docs/company-levels.md).
 *  `first`: the person has no company yet, so this is the first screen they see. */
export default function CreateCompany({ first = false }) {
  const { user, closedCompanies, refreshProfile, switchCompany } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState(EMPTY);
  const [loading, setLoading] = useState(false);
  useUnsaved(!loading && Object.values(form).some((value) => value.trim()));
  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value });

  const { size, business, workplace: elsewhere, ...details } = form;
  // Each business has its usual place of work. Only "Something else" has to say.
  const workplace = BUSINESSES.find((b) => b.id === business)?.workplace || (business && elsewhere);
  const firstName = String(user?.name || '').split(' ')[0];
  const setup = size && workplace ? startingSetup(size, workplace) : null;
  const level = setup && LEVELS.find((l) => l.id === setup.level);
  const extra = setup && FEATURES.filter((f) => setup.extraFeatures.includes(f.id)).map((f) => f.name.toLowerCase());

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      const res = await API.post('/companies', { ...details, ...setup, business });
      if (res.data.success) {
        toast.success('Company created');
        await refreshProfile();
        switchCompany(res.data.company);
        // Without a ready-made start of ours, perhaps with one of their own.
        const own = business === 'OTHER' ? await API.get(`/companies/${res.data.company.id}/templates`).then((r) => r.data.templates.length > 0, () => false) : true;
        if (!own) navigate('/dashboard');
        else navigate('/setup/ready', { state: { first: true } });
      }
    } catch (err) {
      console.error('Create company error:', err);
      toast.error(err.response?.data?.message || 'Could not create the company. Try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className={`w-full px-4 py-6 sm:px-6 lg:px-8 ${first ? '' : 'max-w-xl'}`}>
      {first ? (
        <PageHeader
          title={`Welcome${firstName ? `, ${firstName}` : ''}`}
          description="Name your company and your team can start."
          keepDescription
          actions={<Link to="/invites" className="ws-btn-secondary">I have an invitation</Link>}
        />
      ) : <PageHeader title="Create a company" description="This is the place your team joins. You will be its owner." />}
      {first && closedCompanies?.length > 0 && <div className="ws-section mt-6 divide-y divide-line"><ClosedCompanies /></div>}

      <div className={first ? 'mt-6 grid items-start gap-y-12 lg:mt-8 lg:grid-cols-[minmax(0,36rem)_minmax(0,1fr)] lg:gap-x-20' : 'mt-6'}>
      <form onSubmit={handleSubmit} className="ws-section space-y-8 p-4 sm:p-6">
        <label className="block">
          <span className={LABEL}>Company name</span>
          <input type="text" required value={form.name} onChange={set('name')} className="ws-input w-full" placeholder="Acme" />
        </label>

        <section>
          <h2 className="mb-3 ws-h">How many people work with you?</h2>
          <ChoiceList name="size" label="How many people work with you?" value={size} onChange={(value) => setForm({ ...form, size: value })} options={TEAM_SIZES} />
        </section>

        <section>
          <h2 className="mb-1 ws-h">What do you do?</h2>
          <p className="mb-3 text-sm text-fg-3">Next you see goals and checklists that fit. You choose what to keep.</p>
          <ChoiceList name="business" label="What do you do?" value={business} onChange={(value) => setForm({ ...form, business: value })} options={BUSINESSES} />
        </section>

        {business === 'OTHER' && (
          <section>
            <h2 className="mb-3 ws-h">Where do you mostly work?</h2>
            <ChoiceList name="workplace" label="Where do you mostly work?" value={elsewhere} onChange={(value) => setForm({ ...form, workplace: value })} options={WORKPLACES} />
          </section>
        )}

        <details>
          <summary className="cursor-pointer text-sm font-medium text-fg-2 hover:text-fg">Add more about the company</summary>
          <div className="mt-4 space-y-4">
            <label className="block">
              <span className={LABEL}>Description</span>
              <textarea rows={3} value={form.description} onChange={set('description')} className="ws-input w-full resize-none" placeholder="What your company does" />
            </label>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <label className="block">
                <span className={LABEL}>Website</span>
                <input type="text" value={form.website} onChange={set('website')} className="ws-input w-full" placeholder="https://acme.com" />
              </label>
              <label className="block">
                <span className={LABEL}>Industry</span>
                <input type="text" value={form.industry} onChange={set('industry')} className="ws-input w-full" placeholder="Air conditioning" />
              </label>
            </div>
          </div>
        </details>

        <div className="space-y-4">
          {level && (
            <p role="status" className="animate-fade-in text-sm text-fg-2">
              You start with <span className="font-medium text-fg">{level.name}{extra.length > 0 && ` and ${extra.join(', ')}`}</span>. {level.text} You can change this at any time in Settings.
            </p>
          )}
          <button type="submit" disabled={loading} className="ws-btn-primary max-lg:min-h-12 max-lg:w-full">
            {loading ? <Spinner className="w-5" /> : 'Create company'}
          </button>
        </div>
      </form>
      {first && <HowItGoes />}
      </div>
    </div>
  );
}
