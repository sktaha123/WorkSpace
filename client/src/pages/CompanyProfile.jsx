import Avatar from '../components/ui/Avatar';
import PageHeader from '../components/PageHeader';
import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { usePermissions } from '../hooks/usePermissions';
import API from '../services/api';
import {
  Shield, Camera, ShieldCheck
} from 'lucide-react';
import SettingsLayout, { SettingsSection, SettingsRow } from '../components/settings/SettingsLayout';
import Elsewhere from '../components/settings/Elsewhere';
import toast from 'react-hot-toast';
import { shrinkPhoto } from '../utils/photo';
import useUnsaved from '../hooks/useUnsaved';
import SetupSection from '../components/settings/SetupSection';
import PermissionsSection from '../components/settings/PermissionsSection';
import HandOverSection from '../components/settings/HandOverSection';
import CloseSection from '../components/settings/CloseSection';
import StorageSection from '../components/settings/StorageSection';
import AccessRestricted from '../components/AccessRestricted';
import LoadFailed from '../components/LoadFailed';
import { PageSkeleton } from '../components/SkeletonLoader';
import { Spinner } from '../components/Brand';

const COMPANY_TYPES = [
  { id: 'OFFICE', label: 'In-Office' },
  { id: 'REMOTE', label: 'Fully Remote' },
  { id: 'HYBRID', label: 'Hybrid' },
];

const SOCIAL_PLATFORMS = ['linkedin', 'twitter', 'facebook', 'instagram', 'youtube', 'website'];

const MAX_LOGO = 500 * 1024; // the server takes no more
const LOGO_PIXELS = 512 * 512;

function Settings() {
  const { activeCompany, updateActiveCompany, refreshProfile } = useAuth();
  const companyId = activeCompany?.id;
  // The Owner decides who edits the profile (Permissions); the server enforces the same rule.
  const { canEditCompanyProfile: canManage, mayAll, isOwner } = usePermissions();
  const clearsFiles = mayAll('COMPANY_FILES');

  const [companyDetails, setCompanyDetails] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [saved, setSaved] = useState(null); // the form as the server has it
  const [formData, setFormData] = useState({
    name: '',
    description: '',
    industry: '',
    website: '',
    companyType: 'OFFICE',
    email: '',
    phone: '',
    address: '',
    city: '',
    state: '',
    country: '',
    postalCode: '',
    employeeCount: '0',
    socialLinks: { linkedin: '', twitter: '', facebook: '', instagram: '', youtube: '', website: '' },
  });

  const [logoFile, setLogoFile] = useState(null);
  const [logoPreview, setLogoPreview] = useState(null);
  const logoInputRef = useRef(null);

  const fetchCompany = useCallback(async () => {
    if (!companyId) return;
    try {
      const res = await API.get(`/companies/${companyId}`, { noSaved: true });
      if (res.data.success) {
        const c = res.data.company;
        setCompanyDetails(c);
        const form = {
          name: c.name || '',
          description: c.description || '',
          industry: c.industry || '',
          website: c.website || '',
          companyType: c.company_type || 'OFFICE',
          email: c.email || '',
          phone: c.phone || '',
          address: c.address || '',
          city: c.city || '',
          state: c.state || '',
          country: c.country || '',
          postalCode: c.postal_code || '',
          employeeCount: c.employee_count?.toString() || '0',
          socialLinks: c.social_links || { linkedin: '', twitter: '', facebook: '', instagram: '', youtube: '', website: '' },
        };
        setFormData(form);
        setSaved(form);
        setLogoPreview(c.logo);
      }
    } catch (err) {
      console.error('Fetch company profile error:', err);
      toast.error('Failed to load company details.');
    } finally {
      setLoading(false);
    }
  }, [companyId]);

  useEffect(() => {
    fetchCompany();
  }, [fetchCompany]);

  const [, setParams] = useSearchParams();
  const changed = canManage && Boolean(saved) && (Boolean(logoFile) || JSON.stringify(formData) !== JSON.stringify(saved));
  useUnsaved(changed);

  // The save bar appears over the bottom of the screen: keep the field being typed in above it.
  useEffect(() => {
    if (!changed) return;
    const field = document.activeElement;
    if (field?.matches('input, textarea') && window.matchMedia('(max-width: 1023px)').matches) field.scrollIntoView({ block: 'center' });
  }, [changed]);

  const handleLogoSelect = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      // Only a large one is redrawn: that fills see-through parts with white.
      const logo = file.size > MAX_LOGO ? (await shrinkPhoto(file, LOGO_PIXELS)).file : file;
      setLogoFile(logo);
      setLogoPreview(URL.createObjectURL(logo));
      toast.success('Logo chosen. Save to use it.');
    } catch (err) {
      toast.error(err.message);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!canManage) {
      toast.error('You can look at these details, not change them.');
      return;
    }

    setSaving(true);
    try {
      const data = new FormData();
      Object.keys(formData).forEach(key => {
        if (key === 'socialLinks') {
          data.append(key, JSON.stringify(formData[key]));
        } else {
          data.append(key, formData[key]);
        }
      });

      if (logoFile) {
        data.append('logo', logoFile);
      }

      const res = await API.put(`/companies/${activeCompany.id}/profile`, data, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });

      if (res.data.success) {
        toast.success('Company profile saved');
        setLogoFile(null);

        const updatedCompany = res.data.company;
        if (updatedCompany && activeCompany) {
          updateActiveCompany(prev => prev ? { ...prev, ...updatedCompany } : updatedCompany);
          setLogoPreview(updatedCompany.logo || null);
        }

        await refreshProfile();
        await fetchCompany();
      }
    } catch (err) {
      console.error('Company update error:', err);
      toast.error(err.response?.data?.message || 'Could not save. Try again.');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <PageSkeleton shape="settings" width="max-w-5xl" />;
  }
  // Never an empty form: saving it would replace the company's real details.
  if (!saved) return <LoadFailed onRetry={() => { setLoading(true); fetchCompany(); }} />;

  // A field that is wrong may be in a section that is not open: go there and say so.
  const showWrong = (e) => {
    e.preventDefault();
    const field = e.target;
    if (field !== field.form.querySelector(':invalid')) return;
    toast.error(field.required && !field.value ? 'Write the company name.' : `Check this: ${field.value}`);
    setParams({ show: field.closest('section').id }, { replace: true });
  };

  const set = (key) => (e) => setFormData({ ...formData, [key]: e.target.value });
  const field = (key, label, props = {}) => (
    <SettingsRow label={label} htmlFor={`company-${key}`}>
      <input id={`company-${key}`} type="text" value={formData[key]} onChange={set(key)} disabled={!canManage} className="ws-input max-w-md" {...props} />
    </SettingsRow>
  );
  const people = companyDetails?.company_members || [];

  return (
    <div className="w-full max-w-5xl space-y-4 px-4 py-4 sm:space-y-6 sm:px-6 sm:py-6 lg:px-8">
      <SettingsLayout
        header={(
          <PageHeader
            title="Company profile"
            description={canManage ? 'What people see about your company, inside Goalstrand and on its public page.' : 'You can look at these details, not change them.'}
            actions={companyDetails?.is_verified ? (
              <span className="ws-badge ws-badge-green"><ShieldCheck className="h-4 w-4" /> Verified</span>
            ) : (
              <span className="ws-badge ws-badge-gray"><Shield className="h-4 w-4" /> Not verified</span>
            )}
          />
        )}
        after={<Elsewhere />}
        sections={[
          { id: 'setup', label: 'How you use it', hint: 'Which screens your team sees' },
          { id: 'permissions', label: 'Permissions', hint: 'Who may do what' },
          { id: 'general', label: 'General', hint: 'Logo, name and what you do' },
          { id: 'contact', label: 'Contact', hint: 'Email, phone and website' },
          { id: 'location', label: 'Location', hint: 'Your address' },
          { id: 'links', label: 'Links', hint: 'LinkedIn, Instagram and others' },
          ...(clearsFiles ? [{ id: 'storage', label: 'File space', hint: 'How much photos and files take up' }] : []),
          ...(isOwner ? [{ id: 'hand-over', label: 'Hand over', hint: 'Make someone else the owner' }, { id: 'data', label: 'Company data', hint: 'Download everything in Excel' }, { id: 'close', label: 'Close the company', hint: 'For everyone in it' }] : []),
        ]}
      >
        <SetupSection canChange={isOwner} />
        <PermissionsSection canChange={isOwner} />

        <form onSubmit={handleSubmit} onInvalidCapture={showWrong} id="company-profile-form">
          <SettingsSection id="general" title="General">
            <SettingsRow label="Logo" description="A square image looks best.">
              <div className="flex items-center gap-3">
                <Avatar name={formData.name || 'Company'} src={logoPreview} size="xl" square />
                {canManage && (
                  <button type="button" onClick={() => logoInputRef.current?.click()} className="ws-btn-secondary">
                    <Camera className="h-4 w-4" /> Change logo
                  </button>
                )}
                <input ref={logoInputRef} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={handleLogoSelect} />
              </div>
            </SettingsRow>
            {field('name', 'Company name', { required: true })}
            {field('industry', 'Industry', { placeholder: 'Software' })}
            <SettingsRow label="How you work" htmlFor="company-type">
              <select id="company-type" value={formData.companyType} onChange={set('companyType')} disabled={!canManage} className="ws-input max-w-md">
                {COMPANY_TYPES.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
              </select>
            </SettingsRow>
            <SettingsRow label="About" description="What the company does." htmlFor="company-description">
              <textarea id="company-description" rows={4} value={formData.description} onChange={set('description')} disabled={!canManage} className="ws-input max-w-md resize-none" />
            </SettingsRow>
          </SettingsSection>

          <SettingsSection id="contact" title="Contact">
            {field('email', 'Work email', { type: 'email', placeholder: 'contact@company.com' })}
            {field('phone', 'Phone', { type: 'tel', placeholder: '+91 98765 43210' })}
            {field('website', 'Website', { placeholder: 'https://company.com' })}
          </SettingsSection>

          <SettingsSection id="location" title="Location" description="Shown to employees and on your public page.">
            {field('address', 'Street address')}
            {field('city', 'City')}
            {field('state', 'State or province')}
            {field('country', 'Country')}
            {field('postalCode', 'Postal code')}
          </SettingsSection>

          <SettingsSection id="links" title="Links" description="Shown on your public company page.">
            {SOCIAL_PLATFORMS.map((social) => (
              <SettingsRow key={social} label={social.charAt(0).toUpperCase() + social.slice(1)} htmlFor={`social-${social}`}>
                <input
                  id={`social-${social}`}
                  type="url"
                  value={formData.socialLinks[social] || ''}
                  onChange={(e) => setFormData({ ...formData, socialLinks: { ...formData.socialLinks, [social]: e.target.value } })}
                  disabled={!canManage}
                  placeholder="https://"
                  className="ws-input max-w-md"
                />
              </SettingsRow>
            ))}
          </SettingsSection>

          {canManage && (
            <div className={`sticky bottom-2 z-10 items-center justify-between gap-3 rounded-2xl border border-line bg-surface px-4 py-3 shadow-pop md:bottom-4 ${changed || saving ? 'mt-4 flex animate-fade-in' : 'hidden'}`}>
              <p className="text-xs text-fg-3">{logoFile ? 'The new logo uploads when you save.' : 'Changes apply when you save.'}</p>
              <button type="submit" disabled={saving} className="ws-btn-primary shrink-0 whitespace-nowrap">{saving ? <><Spinner className="w-4" /> Saving…</> : 'Save changes'}</button>
            </div>
          )}
        </form>

        {clearsFiles && <StorageSection companyId={companyId} />}

        {isOwner && <HandOverSection people={people} />}
        {isOwner && <CloseSection />}
      </SettingsLayout>
    </div>
  );
}

/** Company settings: only for those who can change them. */
export default function CompanyProfile() {
  const { may } = usePermissions();
  return may('COMPANY_PROFILE') || may('COMPANY_FILES') ? <Settings /> : <AccessRestricted message="Company settings are for the people the owner chose." />;
}
