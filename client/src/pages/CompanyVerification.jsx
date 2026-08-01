import React, { useState, useEffect, useCallback } from 'react';
import { useAuth } from '../context/AuthContext';
import API from '../services/api';
import {
  ShieldCheck, Shield, Send, Building2,
  CheckCircle2, AlertCircle, Clock, Lock
} from 'lucide-react';
import toast from 'react-hot-toast';
import { CardSkeleton } from '../components/SkeletonLoader';

// Settings-style row: label + helper text on the left, control on the right.
// Stacks to a single column on mobile, splits 4/8 from md upward.
function SettingsRow({ label, description, children, htmlFor }) {
  return (
    <div className="grid grid-cols-1 md:grid-cols-12 gap-2 md:gap-8 py-5 first:pt-0 last:pb-0">
      <div className="md:col-span-4">
        <label htmlFor={htmlFor} className="text-sm font-bold text-slate-900 block">
          {label}
        </label>
        {description && (
          <p className="text-xs text-slate-500 mt-1 leading-relaxed max-w-xs">{description}</p>
        )}
      </div>
      <div className="md:col-span-8 flex flex-col justify-center min-w-0">
        {children}
      </div>
    </div>
  );
}

// A section within the unified card: icon + title header, divided from the
// section above/below by a single hairline rather than its own card shell.
function Section({ icon: Icon, title, subtitle, bordered = true, children }) {
  return (
    <div className={`px-5 sm:px-6 lg:px-8 py-6 sm:py-7 ${bordered ? 'border-b border-slate-100' : ''}`}>
      <div className="flex items-center gap-2.5 pb-2">
        <Icon className="w-5 h-5 text-[#3f6212] shrink-0" />
        <div className="min-w-0">
          <h2 className="text-sm font-extrabold text-slate-900 truncate">{title}</h2>
          {subtitle && <p className="text-[11px] text-slate-500 font-medium">{subtitle}</p>}
        </div>
      </div>
      <div className="divide-y divide-slate-100">{children}</div>
    </div>
  );
}

const STATUS_BADGE = {
  VERIFIED: { icon: ShieldCheck, className: 'ws-badge ws-badge-neon', iconColor: 'text-[#3f6212]', label: 'Verified Company' },
  PENDING: { icon: Clock, className: 'bg-amber-50 text-amber-800 border border-amber-200', iconColor: 'text-amber-600', label: 'Pending Review' },
  REJECTED: { icon: AlertCircle, className: 'bg-red-50 text-red-800 border border-red-200', iconColor: 'text-red-600', label: 'Declined' },
  UNVERIFIED: { icon: Shield, className: 'ws-badge ws-badge-gray', iconColor: 'text-slate-400', label: 'Unverified' },
};

export default function CompanyVerification() {
  const { activeCompany, user, companies } = useAuth();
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
    nationalIdLink: '',
    aadhaarNumber: '',
    businessRegistrationNumber: '',
    companyDocumentLink: '',
    additionalNotes: '',
  });

  useEffect(() => {
    if (!selectedCompanyId && ownCompanies.length > 0) {
      setSelectedCompanyId(ownCompanies[0].id);
    }
  }, [ownCompanies, selectedCompanyId]);

  const fetchStatus = useCallback(async () => {
    if (!selectedCompany) return;
    try {
      const res = await API.get(`/companies/${selectedCompany.id}/verification`);
      if (res.data.success) {
        setStatusData(res.data);
      }
    } catch (err) {
      console.error('Fetch verification status error:', err);
    } finally {
      setLoading(false);
    }
  }, [selectedCompany]);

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

  if (loading) {
    return <CardSkeleton count={2} />;
  }

  const isVerified = statusData?.isVerified;
  const verificationStatus = statusData?.companyStatus || 'UNVERIFIED';
  const verificationRecord = statusData?.verification;
  const showForm = !isVerified && verificationStatus !== 'PENDING';

  const statusKey = isVerified ? 'VERIFIED' : (verificationStatus === 'PENDING' || verificationStatus === 'REJECTED') ? verificationStatus : 'UNVERIFIED';
  const badge = STATUS_BADGE[statusKey];

  return (
    <div className="space-y-5 sm:space-y-6 animate-fade-in max-w-4xl mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 sm:gap-4">
        <div className="min-w-0">
          <h1 className="text-xl sm:text-2xl lg:text-3xl font-extrabold text-slate-900 tracking-tight flex items-center gap-2 sm:gap-2.5">
            <ShieldCheck className="w-6 h-6 sm:w-7 sm:h-7 text-[#3f6212] shrink-0" />
            <span className="truncate">Company Verification</span>
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 font-medium mt-1">
            Submit business credentials for official Super Admin verification & green badge activation
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <span className={`${badge.className} flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-extrabold`}>
            <badge.icon className={`w-4 h-4 ${badge.iconColor}`} />
            <span>{badge.label}</span>
          </span>
        </div>
      </div>

      {/* Single unified surface: status context flows into the form as one card */}
      <form onSubmit={handleSubmit} id="company-verification-form">
        <div className="ws-card overflow-hidden">
          {statusKey === 'VERIFIED' && (
            <Section icon={CheckCircle2} title="Verification Complete" subtitle="Your organization is fully verified" bordered={false}>
              <p className="text-xs text-slate-600 font-medium leading-relaxed py-2">
                '{activeCompany?.name}' has completed official platform verification. A green verified badge is active across all company views.
              </p>
            </Section>
          )}

          {statusKey === 'PENDING' && (
            <Section icon={Clock} title="Verification Under Review" subtitle="Queued for Super Admin review" bordered={false}>
              <p className="text-xs text-slate-600 font-medium leading-relaxed py-2">
                Your application is currently queued for Super Admin review. You will receive a notification once reviewed.
              </p>
            </Section>
          )}

          {statusKey === 'REJECTED' && (
            <Section icon={AlertCircle} title="Verification Request Declined" subtitle="Correct the details below and re-apply">
              <p className="text-xs text-red-800 font-bold py-2">
                Reason: {verificationRecord?.rejection_reason || 'Information provided did not match official business records.'}
              </p>
            </Section>
          )}

          {showForm && (
            <Section icon={Building2} title="Business Credentials" subtitle="Provide details exactly as they appear on official records" bordered={false}>
              <SettingsRow label="Application For" description="Choose the company you own for this verification request">
                <div className="w-full max-w-md">
                  {ownCompanies.length > 0 ? (
                    <select
                      value={selectedCompany?.id || ''}
                      onChange={(e) => setSelectedCompanyId(e.target.value)}
                      className="ws-input"
                    >
                      {ownCompanies.map((company) => (
                        <option key={company.id} value={company.id}>
                          {company.name}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-600">
                      You do not own any companies yet. Create or own a company to apply for verification.
                    </div>
                  )}
                </div>
              </SettingsRow>

              <SettingsRow label="Identity Holder Full Name" description="Name as printed on official ID" htmlFor="identity-holder">
                <input
                  id="identity-holder"
                  type="text"
                  value={formData.identityHolderName}
                  onChange={e => setFormData({ ...formData, identityHolderName: e.target.value })}
                  placeholder="Name as printed on official ID"
                  className="ws-input max-w-md"
                  required
                />
              </SettingsRow>

              <SettingsRow label="Business Registration Number" htmlFor="registration-number">
                <input
                  id="registration-number"
                  type="text"
                  value={formData.businessRegistrationNumber}
                  onChange={e => setFormData({ ...formData, businessRegistrationNumber: e.target.value })}
                  placeholder="e.g. REG-8839201"
                  className="ws-input max-w-md"
                  required
                />
              </SettingsRow>

              <SettingsRow
                label="National ID Document Link"
                description="Accessible cloud link (Google Drive, Dropbox, OneDrive)"
                htmlFor="national-id-link"
              >
                <input
                  id="national-id-link"
                  type="url"
                  value={formData.nationalIdLink}
                  onChange={e => setFormData({ ...formData, nationalIdLink: e.target.value })}
                  placeholder="https://drive.google.com/file/d/..."
                  className="ws-input max-w-md"
                />
              </SettingsRow>

              <SettingsRow label="Aadhaar Number / Tax ID" description="Optional" htmlFor="aadhaar-number">
                <input
                  id="aadhaar-number"
                  type="text"
                  value={formData.aadhaarNumber}
                  onChange={e => setFormData({ ...formData, aadhaarNumber: e.target.value })}
                  placeholder="XXXX-XXXX-XXXX"
                  className="ws-input max-w-md"
                />
              </SettingsRow>

              <SettingsRow
                label="Company Registration Document Link"
                description="Incorporation Certificate or Business License"
                htmlFor="company-document-link"
              >
                <input
                  id="company-document-link"
                  type="url"
                  value={formData.companyDocumentLink}
                  onChange={e => setFormData({ ...formData, companyDocumentLink: e.target.value })}
                  placeholder="https://drive.google.com/file/d/..."
                  className="ws-input max-w-md"
                  required
                />
              </SettingsRow>

              <SettingsRow label="Additional Notes" description="Any additional details or context for the reviewer" htmlFor="additional-notes">
                <textarea
                  id="additional-notes"
                  rows={3}
                  value={formData.additionalNotes}
                  onChange={e => setFormData({ ...formData, additionalNotes: e.target.value })}
                  placeholder="Any additional details or context for the reviewer..."
                  className="ws-input resize-none max-w-md"
                />
              </SettingsRow>

              <SettingsRow label="Document Handling" description="How submitted links are stored and accessed">
                <div className="flex items-center gap-2 text-xs font-semibold text-amber-900">
                  <Lock className="w-4 h-4 text-amber-600 shrink-0" />
                  <span>Document links only. No raw files are stored on WorkSphere servers. Access is restricted to Super Admin only.</span>
                </div>
              </SettingsRow>
            </Section>
          )}
        </div>
      </form>

      {/* Sticky save bar — sits below the unified card, standard pattern for settings forms */}
      {showForm && (
        <div className="sticky bottom-0 inset-x-0 md:static bg-white/90 md:bg-transparent backdrop-blur md:backdrop-blur-0 border-t md:border-0 border-slate-200 -mx-3 sm:-mx-4 px-3 sm:px-4 py-3 md:py-0 flex justify-end">
          <button
            type="submit"
            form="company-verification-form"
            disabled={submitting}
            className="ws-btn-primary py-2.5 px-6 text-xs disabled:opacity-50 w-full sm:w-auto justify-center"
          >
            <Send className="w-4 h-4" />
            <span>{submitting ? 'Submitting Application...' : 'Submit Verification Request'}</span>
          </button>
        </div>
      )}
    </div>
  );
}