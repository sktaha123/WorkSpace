import React, { useState, useEffect, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import API from '../services/api';
import { ArrowLeft, Globe, Mail, Phone, BadgeCheck, ExternalLink } from 'lucide-react';
import Avatar from '../components/ui/Avatar';
import toast from 'react-hot-toast';

// Official Social Brand SVGs
function LinkedInIcon(props) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" {...props}>
      <path d="M19 3a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h14m-.5 15.5v-5.3a3.26 3.26 0 0 0-3.26-3.26c-.85 0-1.84.52-2.28 1.3v-1.11h-2.79v8.37h2.79v-4.93c0-.77.62-1.4 1.39-1.4a1.4 1.4 0 0 1 1.4 1.4v4.93h2.75M6.88 8.56a1.68 1.68 0 0 0 1.68-1.68c0-.93-.75-1.69-1.68-1.69a1.69 1.69 0 0 0-1.69 1.69c0 .93.76 1.68 1.69 1.68m1.39 9.94v-8.37H5.5v8.37h2.77z" />
    </svg>
  );
}

function TwitterXIcon(props) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" {...props}>
      <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
    </svg>
  );
}

function GitHubIcon(props) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" {...props}>
      <path fillRule="evenodd" clipRule="evenodd" d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0112 6.844c.85.004 1.705.115 2.504.337 1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.019 10.019 0 0022 12.017C22 6.484 17.522 2 12 2z" />
    </svg>
  );
}

function InstagramIcon(props) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" {...props}>
      <path d="M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zM12 0C8.741 0 8.333.014 7.053.072 2.695.272.273 2.69.073 7.052.014 8.333 0 8.741 0 12c0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98 1.281.058 1.689.072 4.948.072 3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98C15.668.014 15.259 0 12 0zm0 5.838a6.162 6.162 0 1 0 0 12.324 6.162 6.162 0 0 0 0-12.324zM12 16a4 4 0 1 1 0-8 4 4 0 0 1 0 8zm6.406-11.845a1.44 1.44 0 1 0 0 2.881 1.44 1.44 0 0 0 0-2.881z" />
    </svg>
  );
}

const SOCIAL_CONFIG = {
  linkedin: { icon: LinkedInIcon, label: 'LinkedIn' },
  twitter: { icon: TwitterXIcon, label: 'X' },
  github: { icon: GitHubIcon, label: 'GitHub' },
  instagram: { icon: InstagramIcon, label: 'Instagram' },
};

const external = (url) => (url.startsWith('http') ? url : `https://${url}`);

function CompanySkeleton() {
  return (
    <div className="mx-auto w-full max-w-4xl space-y-6 px-4 py-6 sm:space-y-8 sm:px-6">
      <div className="skeleton-shimmer h-14 w-72 rounded-lg" />
      <div className="skeleton-shimmer h-48 rounded-2xl" />
    </div>
  );
}

export default function PublicCompanyPage() {
  const { companyId } = useParams();
  const navigate = useNavigate();

  const [company, setCompany] = useState(null);
  const [loading, setLoading] = useState(true);

  const fetchCompany = useCallback(async () => {
    try {
      const res = await API.get(`/companies/public/${companyId}`);
      if (res.data.success) {
        setCompany(res.data.company);
      }
    } catch (err) {
      console.error('Fetch public company error:', err);
      toast.error('Company profile not found.');
      navigate('/dashboard');
    } finally {
      setLoading(false);
    }
  }, [companyId, navigate]);

  useEffect(() => {
    setLoading(true);
    fetchCompany();
  }, [fetchCompany]);

  if (loading) return <CompanySkeleton />;

  if (!company) {
    return (
      <div className="mx-auto max-w-md px-4 py-12 text-center">
        <p className="text-base font-semibold text-fg">Company not found</p>
        <p className="mt-1 text-sm text-fg-3">It may have been removed, or the link is wrong.</p>
        <button type="button" onClick={() => navigate('/dashboard')} className="ws-btn-primary mt-4">Back to Home</button>
      </div>
    );
  }

  const socialLinks = company.social_links || {};
  const socials = Object.entries(SOCIAL_CONFIG).filter(([key]) => socialLinks[key]);
  const hasContact = company.website || company.email || company.phone || socials.length > 0;
  const location = [company.city, company.state, company.country].filter(Boolean).join(', ');
  const facts = [
    ['Members on WorkSphere', company.member_count || 0],
    ['Employees', company.employee_count || 'Not given'],
    ['Type', company.company_type?.replace('_', ' ').toLowerCase() || 'Not given'],
    company.created_at && ['Joined', new Date(company.created_at).toLocaleDateString(undefined, { month: 'long', year: 'numeric' })],
  ].filter(Boolean);
  const role = company.viewer_membership?.role;

  return (
    <div className="mx-auto w-full max-w-4xl space-y-6 px-4 py-4 sm:space-y-8 sm:px-6 sm:py-6">
      <button type="button" onClick={() => navigate(-1)} className="max-lg:hidden inline-flex items-center gap-1.5 text-xs text-fg-3 hover:text-fg">
        <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Back
      </button>

      <header className="flex flex-wrap items-center gap-4">
        <Avatar name={company.name} src={company.logo} size="xl" square />
        <div className="min-w-0 flex-1">
          <h1 className="truncate font-display font-medium text-[30px] leading-[1.1] tracking-[-0.025em] text-fg sm:text-[36px]">{company.name}</h1>
          <p className="mt-0.5 text-sm text-fg-3">{[company.industry, location].filter(Boolean).join(' · ') || 'Company'}</p>
        </div>
        <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
          {role && <span className="ws-badge ws-badge-gray">You are {role === 'EMPLOYEE' ? 'an employee' : `the ${role.toLowerCase()}`}</span>}
          {company.is_verified
            ? <span className="ws-badge ws-badge-green"><BadgeCheck className="h-4 w-4" /> Verified</span>
            : <span className="ws-badge ws-badge-gray">Not verified</span>}
        </div>
      </header>

      <dl className="ws-section grid grid-cols-2 gap-4 p-4 sm:grid-cols-4 sm:p-5">
        {facts.map(([label, value]) => (
          <div key={label}>
            <dt className="text-xs text-fg-3">{label}</dt>
            <dd className="mt-0.5 text-base font-semibold text-fg first-letter:uppercase">{value}</dd>
          </div>
        ))}
      </dl>

      <div className="grid gap-y-8 md:grid-cols-[1fr_300px] md:gap-x-14">
        <section className="ws-section p-4 sm:p-5">
          <h2 className="text-sm font-semibold text-fg">About</h2>
          <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-fg-2">{company.description || 'No description yet.'}</p>
        </section>

        <section className="ws-section p-4 sm:p-5">
          <h2 className="text-sm font-semibold text-fg">Contact</h2>
          {!hasContact && <p className="mt-2 text-sm text-fg-3">No public contact details.</p>}
          <ul className="mt-2 space-y-2 text-sm text-fg-2">
            {company.website && (
              <li>
                <a href={external(company.website)} target="_blank" rel="noopener noreferrer" className="flex items-center gap-2 hover:text-fg">
                  <Globe className="h-4 w-4 shrink-0 text-fg-3" />
                  <span className="min-w-0 truncate">{company.website.replace(/^https?:\/\//, '')}</span>
                  <ExternalLink className="ml-auto h-3.5 w-3.5 shrink-0 text-fg-3" />
                </a>
              </li>
            )}
            {company.email && <li className="flex items-center gap-2"><Mail className="h-4 w-4 shrink-0 text-fg-3" /><span className="truncate">{company.email}</span></li>}
            {company.phone && <li className="flex items-center gap-2"><Phone className="h-4 w-4 shrink-0 text-fg-3" />{company.phone}</li>}
          </ul>
          {socials.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-2 border-t border-line pt-3">
              {socials.map(([key, { icon: Icon, label }]) => (
                <a key={key} href={external(socialLinks[key])} target="_blank" rel="noopener noreferrer" className="ws-btn-secondary">
                  <Icon className="h-3.5 w-3.5 shrink-0" /> {label}
                </a>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
