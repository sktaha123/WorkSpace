import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useAuth } from '../context/AuthContext';
import { usePermissions } from '../hooks/usePermissions';
import API from '../services/api';
import {
  Building2, Save, MapPin, Globe, Mail, Phone, Users, Shield,
  Link as LinkIcon, Camera, Eye, EyeOff, Check, AlertCircle, ShieldCheck
} from 'lucide-react';
import toast from 'react-hot-toast';
import { MapContainer, TileLayer, Marker, Popup, useMap } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { CardSkeleton } from '../components/SkeletonLoader';

// Fix Leaflet default marker icon path issue in Vite
delete L.Icon.Default.prototype._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png',
  iconUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png',
  shadowUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png',
});

// Helper component to re-center Leaflet map dynamically when coordinates change
function RecenterMap({ lat, lng }) {
  const map = useMap();
  useEffect(() => {
    if (lat && lng) {
      map.setView([lat, lng], 13);
    }
  }, [lat, lng, map]);
  return null;
}

const COMPANY_TYPES = [
  { id: 'OFFICE', label: 'In-Office' },
  { id: 'REMOTE', label: 'Fully Remote' },
  { id: 'HYBRID', label: 'Hybrid' },
];

const SOCIAL_PLATFORMS = ['linkedin', 'twitter', 'facebook', 'instagram', 'youtube', 'website'];

const getInitials = (value, fallback = 'U') => {
  const text = String(value || '').trim();
  if (!text) return fallback;
  const words = text.split(/\s+/).filter(Boolean);
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return words.slice(0, 2).map(word => word[0]).join('').toUpperCase();
};

const getDisplayName = (person, fallback = 'User') => {
  if (!person) return fallback;
  return person.name?.trim() || person.username?.trim() || person.email?.split('@')[0] || fallback;
};

const getHandle = (person, fallback = 'user') => {
  if (!person) return fallback;
  return person.username?.trim() || person.email?.split('@')[0] || fallback;
};

// Settings-style row: label + helper text on the left, control on the right.
// Stacks to a single column on mobile, splits 4/8 from md upward — this is what
// keeps every field the same shape regardless of how many fields are in a section.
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

function SectionCard({ icon: Icon, title, subtitle, children }) {
  return (
    <div className="ws-card p-5 sm:p-6 lg:p-8">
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

export default function CompanyProfile() {
  const { activeCompany, user, updateActiveCompany, refreshProfile } = useAuth();
  const { canManage } = usePermissions();

  const [companyDetails, setCompanyDetails] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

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

  // Map coordinates (default to New York or geocoded)
  const [mapCoords, setMapCoords] = useState({ lat: 40.7128, lng: -74.0060 });
  const [geocoding, setGeocoding] = useState(false);

  const fetchCompany = useCallback(async () => {
    if (!activeCompany) return;
    try {
      const res = await API.get(`/companies/${activeCompany.id}`);
      if (res.data.success) {
        const c = res.data.company;
        setCompanyDetails(c);
        setFormData({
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
        });
        setLogoPreview(c.logo);

        // Attempt initial geocoding if address present
        if (c.address || c.city) {
          geocodeAddress(`${c.address || ''} ${c.city || ''} ${c.country || ''}`);
        }
      }
    } catch (err) {
      console.error('Fetch company profile error:', err);
      toast.error('Failed to load company details.');
    } finally {
      setLoading(false);
    }
  }, [activeCompany]);

  useEffect(() => {
    setLoading(true);
    fetchCompany();
  }, [fetchCompany]);

  // Geocode address string to Lat/Lng via Nominatim OpenStreetMap API (free)
  const geocodeAddress = async (queryStr) => {
    if (!queryStr?.trim()) return;
    setGeocoding(true);
    try {
      const res = await fetch(`https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(queryStr)}`);
      const data = await res.json();
      if (data && data.length > 0) {
        const lat = parseFloat(data[0].lat);
        const lon = parseFloat(data[0].lon);
        setMapCoords({ lat, lng: lon });
      }
    } catch {
      // Silently keep default coords
    } finally {
      setGeocoding(false);
    }
  };

  const handleAddressChange = (newAddress, newCity, newCountry) => {
    const fullQuery = `${newAddress || formData.address} ${newCity || formData.city} ${newCountry || formData.country}`;
    geocodeAddress(fullQuery);
  };

  const handleLogoSelect = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 500 * 1024) {
      toast.error(`Logo file size exceeds 500 KB limit. (Your file: ${(file.size / 1024).toFixed(1)} KB)`);
      return;
    }

    setLogoFile(file);
    setLogoPreview(URL.createObjectURL(file));
    toast.success('Logo selected! Click "Save Changes" to upload.');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!canManage) {
      toast.error('Only company owners and admins can update company details.');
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
        toast.success('Company profile updated successfully!');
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
      toast.error(err.response?.data?.message || 'Failed to update company profile.');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleMemberVisibility = async (memberId, currentVisible) => {
    try {
      const res = await API.patch(`/companies/${activeCompany.id}/members/${memberId}/directory-visibility`, {
        directoryVisible: !currentVisible,
      });

      if (res.data.success) {
        toast.success(currentVisible ? 'Member hidden from directory.' : 'Member visible in directory.');
        setCompanyDetails(prev => ({
          ...prev,
          company_members: prev.company_members.map(m => m.id === memberId ? { ...m, directory_visible: !currentVisible } : m)
        }));
      }
    } catch {
      toast.error('Failed to update directory visibility.');
    }
  };

  if (loading) {
    return <CardSkeleton count={3} />;
  }

  return (
    <div className="space-y-5 sm:space-y-6 animate-fade-in max-w-5xl lg:max-w-6xl xl:max-w-7xl mx-auto px-3 sm:px-4 lg:px-6 xl:px-0 pb-24 md:pb-6">
      {/* Header Banner */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 sm:gap-4">
        <div className="min-w-0">
          <h1 className="text-xl sm:text-2xl lg:text-3xl font-extrabold text-slate-900 tracking-tight flex items-center gap-2 sm:gap-2.5">
            <Building2 className="w-6 h-6 sm:w-7 sm:h-7 text-[#3f6212] shrink-0" />
            <span className="truncate">Company Profile & Directory</span>
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 font-medium mt-1">
            Manage organization info, location map, social presence & employee directory visibility
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {companyDetails?.is_verified ? (
            <span className="ws-badge ws-badge-neon flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-black">
              <ShieldCheck className="w-4 h-4 text-[#3f6212]" />
              <span>Verified Company</span>
            </span>
          ) : (
            <span className="ws-badge ws-badge-gray flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-extrabold">
              <Shield className="w-4 h-4 text-slate-400" />
              <span>Unverified</span>
            </span>
          )}
        </div>
      </div>

      <form onSubmit={handleSubmit} id="company-profile-form" className="space-y-5 sm:space-y-6">
        {/* General Information */}
        <SectionCard icon={Building2} title="General Information" subtitle="Basic details shown across your organization">
          <SettingsRow
            label="Company Logo"
            description="Square image recommended. JPG, PNG or WEBP, up to 500KB."
          >
            <div className="flex items-center gap-4">
              <div className="relative w-16 h-16 rounded-2xl text-white font-black text-xl flex items-center justify-center shadow-lg overflow-hidden shrink-0 bg-slate-900">
                {logoPreview ? (
                  <img src={logoPreview} alt="Company Logo" className="w-full h-full object-cover" />
                ) : (
                  <span>{getInitials(formData.name || 'Company', 'C')}</span>
                )}
              </div>
              {canManage && (
                <button
                  type="button"
                  onClick={() => logoInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs transition"
                >
                  <Camera className="w-3.5 h-3.5" />
                  <span>Change logo</span>
                </button>
              )}
              <input
                ref={logoInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="hidden"
                onChange={handleLogoSelect}
              />
            </div>
          </SettingsRow>

          <SettingsRow label="Company Name" htmlFor="company-name">
            <input
              id="company-name"
              type="text"
              value={formData.name}
              onChange={e => setFormData({ ...formData, name: e.target.value })}
              disabled={!canManage}
              className="ws-input font-bold max-w-md"
              required
            />
          </SettingsRow>

          <SettingsRow label="Industry" htmlFor="company-industry">
            <input
              id="company-industry"
              type="text"
              value={formData.industry}
              onChange={e => setFormData({ ...formData, industry: e.target.value })}
              disabled={!canManage}
              placeholder="e.g. Software & Technology"
              className="ws-input max-w-md"
            />
          </SettingsRow>

          <SettingsRow label="Company Type" description="How your team primarily works" htmlFor="company-type">
            <select
              id="company-type"
              value={formData.companyType}
              onChange={e => setFormData({ ...formData, companyType: e.target.value })}
              disabled={!canManage}
              className="ws-input max-w-md"
            >
              {COMPANY_TYPES.map(t => (
                <option key={t.id} value={t.id}>{t.label}</option>
              ))}
            </select>
          </SettingsRow>

          <SettingsRow
            label="Description"
            description="Tell team members and clients about your organization"
            htmlFor="company-description"
          >
            <textarea
              id="company-description"
              rows={3}
              value={formData.description}
              onChange={e => setFormData({ ...formData, description: e.target.value })}
              disabled={!canManage}
              placeholder="Tell team members and clients about your organization..."
              className="ws-input resize-none max-w-md"
            />
          </SettingsRow>
        </SectionCard>

        {/* Contact Details */}
        <SectionCard icon={Mail} title="Contact Details" subtitle="How people can reach your organization">
          <SettingsRow label="Work Email" htmlFor="company-email">
            <input
              id="company-email"
              type="email"
              value={formData.email}
              onChange={e => setFormData({ ...formData, email: e.target.value })}
              disabled={!canManage}
              placeholder="contact@company.com"
              className="ws-input max-w-md"
            />
          </SettingsRow>

          <SettingsRow label="Phone Number" htmlFor="company-phone">
            <input
              id="company-phone"
              type="text"
              value={formData.phone}
              onChange={e => setFormData({ ...formData, phone: e.target.value })}
              disabled={!canManage}
              placeholder="+1 (555) 000-0000"
              className="ws-input max-w-md"
            />
          </SettingsRow>

          <SettingsRow label="Website URL" htmlFor="company-website">
            <input
              id="company-website"
              type="text"
              value={formData.website}
              onChange={e => setFormData({ ...formData, website: e.target.value })}
              disabled={!canManage}
              placeholder="https://company.com"
              className="ws-input max-w-md"
            />
          </SettingsRow>
        </SectionCard>

        {/* Location & Map */}
        <SectionCard icon={MapPin} title="Office Location" subtitle={geocoding ? 'Updating map…' : 'Shown to employees and on your public page'}>
          <SettingsRow label="Street Address" htmlFor="company-address">
            <input
              id="company-address"
              type="text"
              value={formData.address}
              onChange={e => {
                setFormData({ ...formData, address: e.target.value });
                handleAddressChange(e.target.value, formData.city, formData.country);
              }}
              disabled={!canManage}
              placeholder="123 Tech Boulevard, Suite 400"
              className="ws-input max-w-md"
            />
          </SettingsRow>

          <SettingsRow label="City & State" htmlFor="company-city">
            <div className="grid grid-cols-2 gap-3 max-w-md">
              <input
                id="company-city"
                type="text"
                value={formData.city}
                onChange={e => {
                  setFormData({ ...formData, city: e.target.value });
                  handleAddressChange(formData.address, e.target.value, formData.country);
                }}
                disabled={!canManage}
                placeholder="City"
                className="ws-input"
              />
              <input
                type="text"
                value={formData.state}
                onChange={e => setFormData({ ...formData, state: e.target.value })}
                disabled={!canManage}
                placeholder="State / Province"
                className="ws-input"
              />
            </div>
          </SettingsRow>

          <SettingsRow label="Country & Postal Code" htmlFor="company-country">
            <div className="grid grid-cols-2 gap-3 max-w-md">
              <input
                id="company-country"
                type="text"
                value={formData.country}
                onChange={e => {
                  setFormData({ ...formData, country: e.target.value });
                  handleAddressChange(formData.address, formData.city, e.target.value);
                }}
                disabled={!canManage}
                placeholder="Country"
                className="ws-input"
              />
              <input
                type="text"
                value={formData.postalCode}
                onChange={e => setFormData({ ...formData, postalCode: e.target.value })}
                disabled={!canManage}
                placeholder="Postal code"
                className="ws-input"
              />
            </div>
          </SettingsRow>

          <SettingsRow label="Map Preview" description="Automatically located from the address above">
            <div className="w-full h-56 sm:h-64 lg:h-72 rounded-2xl overflow-hidden border border-slate-200 shadow-inner relative z-0">
              <MapContainer
                center={[mapCoords.lat, mapCoords.lng]}
                zoom={13}
                scrollWheelZoom={false}
                style={{ width: '100%', height: '100%' }}
              >
                <RecenterMap lat={mapCoords.lat} lng={mapCoords.lng} />
                <TileLayer
                  attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
                  url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                />
                <Marker position={[mapCoords.lat, mapCoords.lng]}>
                  <Popup>
                    <strong className="text-slate-900">{formData.name || 'Company HQ'}</strong><br />
                    {formData.address || 'Company Location'}
                  </Popup>
                </Marker>
              </MapContainer>
            </div>
          </SettingsRow>
        </SectionCard>

        {/* Social Links */}
        <SectionCard icon={Globe} title="Social Media Links" subtitle="Displayed on your public company page">
          {SOCIAL_PLATFORMS.map((social) => (
            <SettingsRow key={social} label={social.charAt(0).toUpperCase() + social.slice(1)} htmlFor={`social-${social}`}>
              <input
                id={`social-${social}`}
                type="url"
                value={formData.socialLinks[social] || ''}
                onChange={e => setFormData({
                  ...formData,
                  socialLinks: { ...formData.socialLinks, [social]: e.target.value }
                })}
                disabled={!canManage}
                placeholder={`https://${social}.com/yourcompany`}
                className="ws-input max-w-md"
              />
            </SettingsRow>
          ))}
        </SectionCard>

        {/* Sticky save bar — standard pattern for long settings forms */}
        {canManage && (
          <div className="sticky bottom-0 inset-x-0 md:static bg-white/90 md:bg-transparent backdrop-blur md:backdrop-blur-0 border-t md:border-0 border-slate-200 -mx-3 sm:-mx-4 lg:-mx-6 xl:-mx-0 px-3 sm:px-4 lg:px-6 xl:px-0 py-3 md:py-0 flex justify-end">
            <button
              type="submit"
              form="company-profile-form"
              disabled={saving}
              className="ws-btn-primary py-2.5 px-6 text-xs disabled:opacity-50 w-full sm:w-auto justify-center"
            >
              <Save className="w-4 h-4" />
              <span>{saving ? 'Saving...' : 'Save Changes'}</span>
            </button>
          </div>
        )}
      </form>

      {/* Employee Directory */}
      <SectionCard icon={Users} title="Employee Directory" subtitle={`${companyDetails?.company_members?.length || 0} members`}>
        {companyDetails?.company_members?.map((m) => {
          const p = m.profiles || {};
          const isVisible = m.directory_visible !== false;
          const isSelf = m.user_id === user?.id;

          return (
            <div key={m.id} className="py-3 first:pt-0 last:pb-0 flex items-center justify-between gap-3 sm:gap-4 hover:bg-slate-50/60 rounded-xl px-2 -mx-2 transition">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-slate-900 text-white font-bold text-xs flex items-center justify-center overflow-hidden shrink-0">
                  {p.avatar_url ? (
                    <img src={p.avatar_url} alt="" className="w-full h-full object-cover" />
                  ) : (
                    (p.name || p.username || p.email || 'E').slice(0, 2).toUpperCase()
                  )}
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-extrabold text-slate-900 truncate">{getDisplayName(p, 'Member')}</p>
                  <p className="text-[10px] text-slate-500 font-mono truncate">@{getHandle(p, 'user')} • <strong className="text-slate-700">{m.role}</strong></p>
                </div>
              </div>

              <div className="flex items-center gap-2 sm:gap-3 shrink-0">
                <span className={`ws-badge text-[9px] hidden sm:inline-flex ${isVisible ? 'ws-badge-neon' : 'ws-badge-gray'}`}>
                  {isVisible ? 'Visible in Directory' : 'Hidden'}
                </span>

                {(isSelf || canManage) && (
                  <button
                    onClick={() => handleToggleMemberVisibility(m.id, isVisible)}
                    className="p-1.5 rounded-lg hover:bg-slate-200/60 text-slate-500 transition"
                    title={isVisible ? 'Hide from directory' : 'Show in directory'}
                  >
                    {isVisible ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4 text-slate-400" />}
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </SectionCard>
    </div>
  );
}