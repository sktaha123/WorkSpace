import { useState } from 'react';
import toast from 'react-hot-toast';
import API from '../services/api';
import { useAuth } from '../context/AuthContext';
import { usePermissions } from '../hooks/usePermissions';
import AccessRestricted from '../components/AccessRestricted';
import PageHeader from '../components/PageHeader';
import SettingsLayout from '../components/settings/SettingsLayout';
import Elsewhere from '../components/settings/Elsewhere';
import FieldsSection from '../components/work/FieldsSection';
import PricesSection from '../components/work/PricesSection';
import StagesSection from '../components/work/StagesSection';
import TemplateSection from '../components/work/TemplateSection';

/** Prices, work steps and task details: how this company's work looks (docs/work-setup.md, docs/prices.md). */
export default function WorkSetup() {
  const { activeCompany } = useAuth();
  const { mayAll, isOwner } = usePermissions();
  if (!mayAll('WORK_SETUP')) return <AccessRestricted message="Only the people the owner chose can change prices and steps." />;
  return <Setup key={activeCompany.id} prices={mayAll('PRICES_SEE')} isOwner={isOwner} />;
}

function Setup({ prices, isOwner }) {
  const { activeCompany, updateActiveCompany } = useAuth();
  const [saving, setSaving] = useState(false);
  const save = async (change, done) => {
    setSaving(true);
    try {
      const { data } = await API.patch(`/companies/${activeCompany.id}/work`, change);
      updateActiveCompany((company) => ({ ...company, ...data.company }));
      toast.success(done);
      return data.company;
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not save this. Try again.');
      return null;
    } finally {
      setSaving(false);
    }
  };
  return (
    <div className="w-full max-w-5xl space-y-4 px-4 py-4 sm:space-y-6 sm:px-6 sm:py-6 lg:px-8">
      <SettingsLayout
        header={<PageHeader title="Work and prices" description="Make the app fit how you work. You can change it at any time." />}
        after={<Elsewhere />}
        sections={[
          ...(prices ? [{ id: 'prices', label: 'Price list', hint: 'What you do, and for how much' }] : []),
          { id: 'steps', label: 'Work steps', hint: 'From new to finished, in your words' },
          { id: 'details', label: 'Task details', hint: 'Extra things to fill in on a task' },
          ...(isOwner ? [{ id: 'template', label: 'Your templates', hint: 'Use this way of working again' }] : []),
        ]}
      >
        {prices && <PricesSection onCurrency={(currency) => save({ currency }, 'Saved')} saving={saving} />}
        <StagesSection onSave={save} saving={saving} />
        <FieldsSection onSave={save} saving={saving} />
        {isOwner && <TemplateSection />}
      </SettingsLayout>
    </div>
  );
}
