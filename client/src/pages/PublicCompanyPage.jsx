import React, { useState, useEffect, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import API from '../services/api';
import {
  ArrowLeft, Building2, Globe, Mail, Phone, MapPin,
  Users, BadgeCheck, Clock, ExternalLink, ShieldCheck, Calendar
} from 'lucide-react';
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
  linkedin: {
    icon: LinkedInIcon,
    label: 'LinkedIn',
    badgeStyle: 'bg-blue-50 text-blue-700 border-blue-200/80 hover:bg-blue-100',
  },
  twitter: {
    icon: TwitterXIcon,
    label: 'Twitter / X',
    badgeStyle: 'bg-slate-100 text-slate-900 border-slate-300 hover:bg-slate-200',
  },
  github: {
    icon: GitHubIcon,
    label: 'GitHub',
    badgeStyle: 'bg-slate-900 text-white border-slate-800 hover:bg-slate-800',
  },
  instagram: {
    icon: InstagramIcon,
    label: 'Instagram',
    badgeStyle: 'bg-pink-50 text-pink-700 border-pink-200/80 hover:bg-pink-100',
  },
};

function CompanySkeleton() {
  return (
    <div className="max-w-4xl mx-auto space-y-4 animate-pulse">
      <div className="h-5 w-20 bg-slate-200 rounded-lg" />
      <div className="bg-white rounded-3xl border border-slate-200/80 p-6 sm:p-8 space-y-6">
        <div className="flex items-start gap-5">
          <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-2xl bg-slate-200 shrink-0" />
          <div className="space-y-3 flex-1 pt-1">
            <div className="h-7 bg-slate-200 rounded-lg w-56" />
            <div className="h-4 bg-slate-100 rounded-lg w-36" />
          </div>
        </div>
        <div className="grid grid-cols-3 gap-3 pt-4 border-t border-slate-100">
          {[1, 2, 3].map(i => (
            <div key={i} className="h-16 bg-slate-100 rounded-2xl" />
          ))}
        </div>
      </div>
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
      <div className="max-w-md mx-auto my-12 p-8 text-center bg-white rounded-3xl border border-slate-200/80 shadow-sm space-y-4">
        <div className="w-16 h-16 rounded-2xl bg-slate-100 flex items-center justify-center mx-auto text-slate-400">
          <Building2 className="w-8 h-8" />
        </div>
        <div>
          <h2 className="text-xl font-black text-slate-900 tracking-tight">Company Not Found</h2>
          <p className="text-xs font-medium text-slate-500 mt-1">
            The organization page you are looking for doesn't exist or has been removed.
          </p>
        </div>
        <button
          onClick={() => navigate('/dashboard')}
          className="ws-btn-primary py-2.5 px-5 text-xs font-bold rounded-xl w-full"
        >
          Back to Dashboard
        </button>
      </div>
    );
  }

  const isVerified = company.is_verified;
  const socialLinks = company.social_links || {};
  const hasSocials = Object.values(socialLinks).some(Boolean);
  const hasContact = company.website || company.email || company.phone || hasSocials;
  const location = [company.city, company.state, company.country].filter(Boolean).join(', ');

  return (
    <div className="max-w-4xl mx-auto space-y-4 animate-fade-in pb-12">
      {/* Navigation Header Bar */}
      <div className="flex items-center justify-between">
        <button
          onClick={() => navigate(-1)}
          className="inline-flex items-center gap-2 px-3 py-1.5 text-xs font-extrabold text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-xl transition"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back</span>
        </button>

        {company.viewer_membership && (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-slate-900 text-white text-[11px] font-bold shadow-sm">
            <Users className="w-3.5 h-3.5 text-emerald-400" />
            Your Role: <span className="capitalize">{company.viewer_membership.role?.toLowerCase()}</span>
          </span>
        )}
      </div>

      {/* Main Corporate Card */}
      <div className="bg-white rounded-3xl border border-slate-200/80 shadow-sm overflow-hidden p-6 sm:p-8">
        
        {/* Profile Info Header */}
        <div className="flex flex-col sm:flex-row items-start justify-between gap-5">
          <div className="flex items-start gap-4 sm:gap-6 min-w-0">
            {/* Logo */}
            <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-full bg-slate-900 text-white font-black text-2xl flex items-center justify-center border border-slate-200/80 shadow-sm overflow-hidden shrink-0">
              {company.logo ? (
                <img src={company.logo} alt={company.name} className="w-full h-full object-cover" />
              ) : (
                <Building2 className="w-10 h-10 text-slate-400" />
              )}
            </div>

            {/* Main Company Title & Info */}
            <div className="min-w-0 pt-0.5 space-y-1.5">
              <h1 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight truncate">
                {company.name}
              </h1>

              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-semibold text-slate-500">
                {company.industry && (
                  <span className="text-slate-800 font-bold bg-slate-100 px-2.5 py-0.5 rounded-md">
                    {company.industry}
                  </span>
                )}
                {location && (
                  <span className="flex items-center gap-1 text-slate-600">
                    <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    {location}
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Verification Badge */}
          <div className="shrink-0">
            {isVerified ? (
              <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200/80 text-xs font-extrabold shadow-sm">
                <BadgeCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>Verified</span>
              </div>
            ) : (
              <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-slate-100 text-slate-600 border border-slate-200/80 text-xs font-extrabold">
                <Clock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <span>Unverified</span>
              </div>
            )}
          </div>
        </div>

        {/* Stats Row */}
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 sm:gap-4 mt-6 pt-6 border-t border-slate-100">
          <div className="p-3.5 rounded-2xl bg-slate-50/80 border border-slate-100">
            <p className="text-[10px] font-extrabold uppercase tracking-widest text-slate-400">Team Size</p>
            <p className="text-lg font-black text-slate-900 mt-0.5">
              {company.member_count || 0} <span className="text-xs font-semibold text-slate-500">Members</span>
            </p>
          </div>

          <div className="p-3.5 rounded-2xl bg-slate-50/80 border border-slate-100">
            <p className="text-[10px] font-extrabold uppercase tracking-widest text-slate-400">Employees</p>
            <p className="text-lg font-black text-slate-900 mt-0.5">
              {company.employee_count || '—'}
            </p>
          </div>

          <div className="col-span-2 sm:col-span-1 p-3.5 rounded-2xl bg-slate-50/80 border border-slate-100">
            <p className="text-[10px] font-extrabold uppercase tracking-widest text-slate-400">Company Type</p>
            <p className="text-lg font-black text-slate-900 mt-0.5 capitalize">
              {company.company_type?.replace('_', ' ') || '—'}
            </p>
          </div>
        </div>

        {/* About & Contact Section */}
        {(company.description || hasContact) && (
          <div className="grid grid-cols-1 md:grid-cols-12 gap-8 mt-8 pt-8 border-t border-slate-100">
            
            {/* About Column */}
            <div className="md:col-span-7 space-y-3">
              <h2 className="text-[11px] font-extrabold uppercase tracking-widest text-slate-400">
                About Organization
              </h2>
              {company.description ? (
                <p className="text-sm text-slate-700 font-medium leading-relaxed whitespace-pre-line">
                  {company.description}
                </p>
              ) : (
                <p className="text-xs font-medium text-slate-400 italic">No description provided.</p>
              )}
            </div>

            {/* Direct Contact & Social Links Column */}
            <div className="md:col-span-5 space-y-3.5 md:pl-6 md:border-l md:border-slate-100">
              <h2 className="text-[11px] font-extrabold uppercase tracking-widest text-slate-400">
                Direct Contact & Socials
              </h2>

              {hasContact ? (
                <div className="space-y-2.5">
                  {company.website && (
                    <a
                      href={company.website.startsWith('http') ? company.website : `https://${company.website}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center justify-between p-2.5 rounded-xl border border-slate-200/70 hover:border-slate-300 hover:bg-slate-50 transition group text-xs font-bold text-slate-700"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <Globe className="w-4 h-4 text-slate-400 group-hover:text-slate-900 shrink-0 transition" />
                        <span className="truncate">{company.website.replace(/^https?:\/\//, '')}</span>
                      </div>
                      <ExternalLink className="w-3.5 h-3.5 text-slate-400 group-hover:text-slate-700 shrink-0 ml-2" />
                    </a>
                  )}

                  {company.email && (
                    <div className="flex items-center gap-2.5 p-2.5 rounded-xl border border-slate-100 text-xs font-bold text-slate-700">
                      <Mail className="w-4 h-4 text-slate-400 shrink-0" />
                      <span className="truncate">{company.email}</span>
                    </div>
                  )}

                  {company.phone && (
                    <div className="flex items-center gap-2.5 p-2.5 rounded-xl border border-slate-100 text-xs font-bold text-slate-700">
                      <Phone className="w-4 h-4 text-slate-400 shrink-0" />
                      <span>{company.phone}</span>
                    </div>
                  )}

                  {/* SVG Social Pills */}
                  {hasSocials && (
                    <div className="pt-2">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-2">Social Profiles</p>
                      <div className="flex flex-wrap gap-2">
                        {Object.entries(SOCIAL_CONFIG).map(([key, { icon: Icon, label, badgeStyle }]) => {
                          const url = socialLinks[key];
                          if (!url) return null;
                          return (
                            <a
                              key={key}
                              href={url.startsWith('http') ? url : `https://${url}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-xl border text-xs font-bold transition shadow-xs ${badgeStyle}`}
                            >
                              <Icon className="w-3.5 h-3.5 shrink-0" />
                              <span>{label}</span>
                            </a>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <p className="text-xs text-slate-400 font-medium italic">No public contact info available.</p>
              )}
            </div>
          </div>
        )}

        {/* Footer Meta */}
        <div className="flex flex-wrap items-center justify-between gap-4 mt-8 pt-6 border-t border-slate-100 text-xs font-medium text-slate-500">
          <div className="flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4 text-slate-400" />
            <span>Official WorkSphere Organization Profile</span>
          </div>

          {company.created_at && (
            <div className="flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5 text-slate-400" />
              <span>Joined {new Date(company.created_at).toLocaleDateString('en-US', { year: 'numeric', month: 'long' })}</span>
            </div>
          )}
        </div>

      </div>
    </div>
  );
}