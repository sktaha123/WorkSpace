import React, { useState, useEffect, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import API from '../services/api';
import {
  ArrowLeft, Building2, Globe, Mail, Phone, MapPin,
  Users, BadgeCheck, Shield, Calendar, ExternalLink,
  Share2, BriefcaseBusiness, Sparkles, MessageSquareText
} from 'lucide-react';
import toast from 'react-hot-toast';

const SOCIAL_ICONS = {
  linkedin: { icon: BriefcaseBusiness, label: 'LinkedIn', color: 'text-blue-600' },
  twitter: { icon: Share2, label: 'Twitter/X', color: 'text-sky-500' },
  github: { icon: Sparkles, label: 'GitHub', color: 'text-slate-800' },
  instagram: { icon: MessageSquareText, label: 'Instagram', color: 'text-pink-500' },
};

function CompanySkeleton() {
  return (
    <div className="max-w-4xl mx-auto animate-pulse space-y-4">
      <div className="h-4 w-16 bg-slate-200 rounded-full" />
      <div className="ws-card overflow-hidden">
        <div className="p-6 sm:p-8">
          <div className="flex items-center gap-5">
            <div className="w-24 h-24 rounded-3xl bg-slate-300 shrink-0" />
            <div className="space-y-2 flex-1">
              <div className="h-6 bg-slate-200 rounded-full w-48" />
              <div className="h-3 bg-slate-100 rounded-full w-32" />
            </div>
          </div>
          <div className="flex gap-8 mt-6 pt-5 border-t border-slate-100">
            {[1, 2, 3].map(i => (
              <div key={i} className="h-10 w-20 bg-slate-100 rounded-xl" />
            ))}
          </div>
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
      toast.error('Company not found.');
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
      <div className="ws-card p-12 text-center space-y-3 max-w-lg mx-auto mt-8">
        <Building2 className="w-12 h-12 text-slate-300 mx-auto" />
        <h2 className="text-lg font-extrabold text-slate-900">Company Not Found</h2>
        <button onClick={() => navigate('/dashboard')} className="ws-btn-primary py-2 px-4 text-xs mt-2">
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
    <div className="max-w-4xl mx-auto space-y-4 animate-fade-in">
      {/* Back button */}
      <button
        onClick={() => navigate(-1)}
        className="flex items-center gap-2 text-xs font-extrabold text-slate-600 hover:text-slate-900 transition"
      >
        <ArrowLeft className="w-4 h-4" />
        <span>Back</span>
      </button>

      {/* Single unified surface: identity, stats, about, contact, meta */}
      <div className="ws-card overflow-hidden">
        <div className="p-6 sm:p-8">
          {/* Identity */}
          <div className="flex items-start gap-5">
            <div className="w-24 h-24 rounded-3xl bg-slate-900 text-white font-black text-3xl flex items-center justify-center shadow-sm overflow-hidden shrink-0">
              {company.logo ? (
                <img src={company.logo} alt={company.name} className="w-full h-full object-cover" />
              ) : (
                <Building2 className="w-10 h-10 text-white/70" />
              )}
            </div>
            <div className="flex-1 min-w-0 pt-1">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight truncate">
                  {company.name}
                </h1>
                {isVerified ? (
                  <span className="flex items-center gap-1 text-[10px] font-extrabold bg-emerald-50 text-emerald-700 border border-emerald-200 px-2.5 py-1 rounded-full shrink-0">
                    <BadgeCheck className="w-3 h-3" />
                    Verified
                  </span>
                ) : (
                  <span className="text-[10px] font-bold bg-slate-100 text-slate-500 px-2.5 py-1 rounded-full border border-slate-200 shrink-0">
                    Unverified
                  </span>
                )}
              </div>

              

              <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1.5">
                {company.industry && (
                  <span className="text-sm font-bold text-slate-600">{company.industry}</span>
                )}
                {location && (
                  <span className="flex items-center gap-1.5 text-xs font-medium text-slate-500">
                    <MapPin className="w-3.5 h-3.5" />
                    {location}
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Stats row — inline, Instagram-style */}
          <div className="flex items-center gap-8 mt-6 pt-5 border-t border-slate-100">
            <div>
              <span className="text-lg font-black text-slate-900">{company.member_count || 0}</span>
              <span className="text-xs font-bold text-slate-500 ml-1.5">Members</span>
            </div>
            <div>
              <span className="text-lg font-black text-slate-900">{company.employee_count || '—'}</span>
              <span className="text-xs font-bold text-slate-500 ml-1.5">Employees</span>
            </div>
            <div>
              <span className="text-lg font-black text-slate-900 capitalize">
                {company.company_type?.replace('_', ' ') || '—'}
              </span>
              <span className="text-xs font-bold text-slate-500 ml-1.5">Type</span>
            </div>
          </div>

          {/* About + Contact, divided rather than boxed */}
          {(company.description || hasContact) && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-8 mt-6 pt-6 border-t border-slate-100">
              {company.description && (
                <div className="space-y-2.5">
                  <h2 className="text-[11px] font-extrabold uppercase tracking-widest text-slate-400">About</h2>
                  <p className="text-sm text-slate-700 font-medium leading-relaxed">{company.description}</p>
                </div>
              )}

              <div className="space-y-2.5 md:pl-8 md:border-l md:border-slate-100">
                <h2 className="text-[11px] font-extrabold uppercase tracking-widest text-slate-400">Contact & Links</h2>

                {hasContact ? (
                  <div className="space-y-3">
                    {company.website && (
                      <a
                        href={company.website.startsWith('http') ? company.website : `https://${company.website}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center gap-2.5 text-xs font-semibold text-slate-700 hover:text-slate-900 group"
                      >
                        <Globe className="w-4 h-4 text-slate-400 group-hover:text-slate-600 shrink-0" />
                        <span className="truncate">{company.website}</span>
                        <ExternalLink className="w-3 h-3 text-slate-400 shrink-0 opacity-0 group-hover:opacity-100 transition" />
                      </a>
                    )}

                    {company.email && (
                      <div className="flex items-center gap-2.5 text-xs font-semibold text-slate-700">
                        <Mail className="w-4 h-4 text-slate-400 shrink-0" />
                        <span className="truncate">{company.email}</span>
                      </div>
                    )}

                    {company.phone && (
                      <div className="flex items-center gap-2.5 text-xs font-semibold text-slate-700">
                        <Phone className="w-4 h-4 text-slate-400 shrink-0" />
                        <span>{company.phone}</span>
                      </div>
                    )}

                    {hasSocials && (
                      <div className="flex items-center gap-3 pt-1">
                        {Object.entries(SOCIAL_ICONS).map(([key, { icon: Icon, label, color }]) => {
                          const url = socialLinks[key];
                          if (!url) return null;
                          return (
                            <a
                              key={key}
                              href={url.startsWith('http') ? url : `https://${url}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              title={label}
                              className={`${color} hover:opacity-70 transition`}
                            >
                              <Icon className="w-5 h-5" />
                            </a>
                          );
                        })}
                      </div>
                    )}
                  </div>
                ) : (
                  <p className="text-xs text-slate-400 font-medium italic">No public contact info available.</p>
                )}
              </div>
            </div>
          )}

          {/* Meta footer: verified detail, membership, founded — compact inline row */}
          {(isVerified || company.viewer_membership || company.created_at) && (
            <div className="flex flex-wrap items-center gap-x-6 gap-y-3 mt-6 pt-6 border-t border-slate-100">
              {isVerified && (
                <div className="flex items-center gap-2 text-xs font-semibold text-emerald-700">
                  <Shield className="w-4 h-4 text-emerald-500" />
                  Verified by the WorkSphere team
                </div>
              )}

              {company.viewer_membership && (
                <div className="flex items-center gap-2 text-xs font-semibold text-slate-600">
                  <Users className="w-4 h-4 text-slate-400" />
                  You're a member · <strong className="text-slate-800">{company.viewer_membership.role}</strong>
                </div>
              )}

              {company.created_at && (
                <div className="flex items-center gap-2 text-xs font-medium text-slate-400">
                  <Calendar className="w-3.5 h-3.5" />
                  On WorkSphere since {new Date(company.created_at).toLocaleDateString('en-US', { year: 'numeric', month: 'long' })}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}