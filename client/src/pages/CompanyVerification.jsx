import PageHeader from '../components/PageHeader';
import React, { useState, useEffect, useCallback } from 'react';
import { useAuth } from '../context/AuthContext';
import API from '../services/api';
import {
  Send, Lock, Check
} from 'lucide-react';
import { SettingsSection, SettingsRow } from '../components/settings/SettingsLayout';
import toast from 'react-hot-toast';
import useUnsaved from '../hooks/useUnsaved';
import { PageSkeleton } from '../components/SkeletonLoader';
import AccessRestricted from '../components/AccessRestricted';
import { usePermissions } from '../hooks/usePermissions';
import { Spinner } from '../components/Brand';

const STATUS_LABEL = { VERIFIED: 'Verified', PENDING: 'Under review', REJECTED: 'Declined', UNVERIFIED: 'Not verified' };

// Where an application is: send the documents, wait for the check, get the badge.
function Steps({ status }) {
  const current = status === 'VERIFIED' ? 3 : status === 'PENDING' ? 1 : 0;
  const steps = [
    { title: 'Send documents', text: status === 'REJECTED' ? 'Your last application was declined. Correct it and send again.' : 'Registration number and a link to your document.' },
    { title: 'Review', text: 'A platform admin checks what you sent. You get a notification.' },
    { title: 'Verified', text: 'Your company shows the verified badge.' },
  ];
  return (
    <ol className="ws-section grid gap-px overflow-hidden bg-line sm:grid-cols-3">
      {steps.map((step, i) => (
        <li key={step.title} aria-current={i === current ? 'step' : undefined} className="relative bg-surface p-4">
          {i === current && <span aria-hidden="true" className="absolute inset-x-0 top-0 h-0.5 bg-accent-text" />}
          <p className={`flex items-center gap-2 text-sm font-semibold ${i <= current ? 'text-fg' : 'text-fg-3'}`}>
            {i < current
              ? <Check className="h-4 w-4 text-ok" aria-label="Done" />
              : <span className="text-xs tabular-nums text-fg-3">{i + 1}</span>}
            {step.title}
          </p>
          <p className={`mt-1 text-xs leading-relaxed ${status === 'REJECTED' && i === 0 ? 'text-bad' : 'text-fg-3'}`}>{step.text}</p>
        </li>
      ))}
    </ol>
  );
}

export default function CompanyVerification() {
  const { activeCompany, user, companies } = useAuth();
  const { canSubmitVerification } = usePermissions();
  const [statusData, setStatusData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [selectedCompanyId, setSelectedCompanyId] = useState(activeCompany?.id || null);

  const ownCompanies = (companies || [])
    .filter((membership) => {
      const company = membership?.companies || membership;
      return company && (membership?.role === 'OWNER' || company.owner_id === user?.id);
    })
    .map((membership) => membership?.companies || membership)
    .filter(Boolean);

  const selectedCompany = ownCompanies.find(company => company.id === selectedCompanyId)
    || ownCompanies[0]
    || activeCompany;

  const [formData, setFormData] = useState({
    identityHolderName: '',
    businessRegistrationNumber: '',
    companyDocumentLink: '',
    additionalNotes: '',
  });

  const canApply = statusData && !statusData.isVerified && statusData.companyStatus !== 'PENDING';
  useUnsaved(Boolean(canApply) && !submitting && Object.values(formData).some((value) => value.trim()));

  useEffect(() => {
    if (!selectedCompanyId && ownCompanies.length > 0) {
      setSelectedCompanyId(ownCompanies[0].id);
    }
  }, [ownCompanies, selectedCompanyId]);

  const fetchStatus = useCallback(async () => {
    // Only the Owner can view or submit verification; others never call the endpoint (it would answer 403).
    if (!selectedCompany || !canSubmitVerification) { setLoading(false); return; }
    try {
      const res = await API.get(`/companies/${selectedCompany.id}/verification`);
      if (res.data.success) {
        setStatusData(res.data);
      }
    } catch (err) {
      // Only Owners and Admins may view verification details.
      if (err.response?.status === 403) setStatusData(null);
      console.error('Fetch verification status error:', err);
    } finally {
      setLoading(false);
    }
  }, [selectedCompany, canSubmitVerification]);

  useEffect(() => {
    setLoading(true);
    fetchStatus();
  }, [fetchStatus]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!selectedCompany) {
      toast.error('Please select one of your companies to apply for verification.');
      return;
    }

    if (!formData.identityHolderName?.trim() || !formData.businessRegistrationNumber?.trim() || !formData.companyDocumentLink?.trim()) {
      toast.error('Identity holder name, registration number, and document link are required.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await API.post(`/companies/${selectedCompany.id}/verification`, formData);
      if (res.data.success) {
        toast.success(res.data.message);
        fetchStatus();
      }
    } catch (err) {
      console.error('Verification submission error:', err);
      toast.error(err.response?.data?.message || 'Failed to submit verification request.');
    } finally {
      setSubmitting(false);
    }
  };

  if (!canSubmitVerification) {
    return <AccessRestricted message="Only the company Owner can submit and track verification." />;
  }

  if (loading) {
    return <PageSkeleton shape="settings" width="max-w-4xl" />;
  }

  const isVerified = statusData?.isVerified;
  const verificationStatus = statusData?.companyStatus || 'UNVERIFIED';
  const verificationRecord = statusData?.verification;
  const showForm = !isVerified && verificationStatus !== 'PENDING';
  const statusKey = isVerified ? 'VERIFIED' : (verificationStatus === 'PENDING' || verificationStatus === 'REJECTED') ? verificationStatus : 'UNVERIFIED';

  const input = (key, id, label, props = {}, description) => (
    <SettingsRow label={label} htmlFor={id} description={description}>
      <input id={id} type="text" required value={formData[key]} onChange={(e) => setFormData({ ...formData, [key]: e.target.value })} className="ws-input max-w-md" {...props} />
    </SettingsRow>
  );

  return (
    <div className="mx-auto w-full max-w-4xl space-y-6 px-4 py-4 sm:space-y-8 sm:px-6 sm:py-6 lg:px-8">
      <PageHeader
        title="Verification"
        description={`${selectedCompany?.name || 'Your company'}: ${STATUS_LABEL[statusKey].toLowerCase()}.`}
        actions={ownCompanies.length > 1 && (
          <select aria-label="Company to verify" value={selectedCompany?.id || ''} onChange={(e) => setSelectedCompanyId(e.target.value)} className="ws-input !w-56">
            {ownCompanies.map((company) => <option key={company.id} value={company.id}>{company.name}</option>)}
          </select>
        )}
      />

      <Steps status={statusKey} />

      {statusKey === 'REJECTED' && (
        <p className="ws-section border-bad/40 px-4 py-3 text-sm text-fg-2 sm:px-5">
          <span className="font-semibold text-bad">Reason given: </span>
          {verificationRecord?.rejection_reason || 'The information did not match official business records.'}
        </p>
      )}

      {showForm && (
        <form onSubmit={handleSubmit}>
          <SettingsSection
            id="application"
            title="Application"
            description="Give the details exactly as they appear on official records."
            footer={(
              <button type="submit" disabled={submitting} className="ws-btn-primary">
                {submitting ? <Spinner className="w-4" /> : <Send className="h-4 w-4" />} {submitting ? 'Sending…' : 'Send for review'}
              </button>
            )}
          >
            {input('identityHolderName', 'identity-holder', 'Full name', {}, 'As printed on your official ID.')}
            {input('businessRegistrationNumber', 'registration-number', 'Registration number', { placeholder: 'REG-8839201' })}
            {input('companyDocumentLink', 'company-document-link', 'Document link', { type: 'url', placeholder: 'https://' }, 'Incorporation certificate or business licence.')}
            <SettingsRow label="Notes (optional)" htmlFor="additional-notes">
              <textarea id="additional-notes" rows={3} value={formData.additionalNotes} onChange={(e) => setFormData({ ...formData, additionalNotes: e.target.value })} className="ws-input max-w-md resize-none" />
            </SettingsRow>
            <p className="flex items-start gap-2 px-4 py-3 text-xs leading-relaxed text-fg-3 sm:px-5">
              <Lock className="mt-0.5 h-4 w-4 shrink-0" />
              Only the link is kept. No files are stored on Goalstrand servers and no personal ID numbers are collected. Your company's Owners and Admins and the platform admin can see the application.
            </p>
          </SettingsSection>
        </form>
      )}
    </div>
  );
}
