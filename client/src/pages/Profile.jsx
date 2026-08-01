import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useAuth } from '../context/AuthContext';
import { usePermissions } from '../hooks/usePermissions';
import API from '../services/api';
import {
  User, Save, Mail, Phone, Tag, FileText, Camera, Shield,
  Building, Trash2, Upload, Lock, Eye, EyeOff, UserCheck, Check, X, Clock
} from 'lucide-react';
import toast from 'react-hot-toast';

const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_FILE_SIZE = 500 * 1024; // 500 KB

const PRIVACY_TOGGLES = [
  { key: 'hide_bio', label: 'Bio', description: 'Hide your bio from people who don\'t follow you' },
  { key: 'hide_skills', label: 'Skills List', description: 'Hide your listed skills from non-followers' },
  { key: 'hide_phone', label: 'Phone Number', description: 'Hide your phone number from non-followers' },
  { key: 'hide_companies', label: 'Shared Workspaces', description: 'Hide companies you belong to from non-followers' },
];

// Settings-style row: label + helper text on the left, control on the right.
// Stacks to a single column on mobile, splits 4/8 from md upward — keeps every
// field the same shape regardless of how many fields are in a section.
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

function SectionCard({ icon: Icon, title, subtitle, children, formId, onSubmit }) {
  const Tag = formId ? 'form' : 'div';
  return (
    <Tag {...(formId ? { id: formId, onSubmit } : {})} className="ws-card p-5 sm:p-6 lg:p-8">
      <div className="flex items-center gap-2.5 pb-2">
        <Icon className="w-5 h-5 text-[#3f6212] shrink-0" />
        <div className="min-w-0">
          <h2 className="text-sm font-extrabold text-slate-900 truncate">{title}</h2>
          {subtitle && <p className="text-[11px] text-slate-500 font-medium">{subtitle}</p>}
        </div>
      </div>
      <div className="divide-y divide-slate-100">{children}</div>
    </Tag>
  );
}

export default function Profile() {
  const { user, activeCompany, companies, refreshProfile } = useAuth();
  const { role } = usePermissions();

  const [formData, setFormData] = useState({
    name: user?.name || '',
    bio: user?.bio || '',
    skills: user?.skills || '',
    phone: user?.phone || '',
  });

  const [isPublic, setIsPublic] = useState(user?.is_public !== false);
  const [privacySettings, setPrivacySettings] = useState(user?.privacy_settings || {
    hide_bio: false,
    hide_skills: false,
    hide_phone: false,
    hide_companies: false,
  });

  const [connectionsData, setConnectionsData] = useState({
    followers: [],
    following: [],
    pendingRequests: [],
  });

  const [avatarFile, setAvatarFile] = useState(null);
  const [avatarPreview, setAvatarPreview] = useState(user?.avatar_url || null);
  const [loading, setLoading] = useState(false);
  const [privacyLoading, setPrivacyLoading] = useState(false);
  const fileInputRef = useRef(null);

  const fetchConnections = useCallback(async () => {
    try {
      const res = await API.get('/users/me/connections');
      if (res.data.success) {
        setConnectionsData({
          followers: res.data.followers || [],
          following: res.data.following || [],
          pendingRequests: res.data.pendingRequests || [],
        });
      }
    } catch (err) {
      console.error('Fetch connections error:', err);
    }
  }, []);

  useEffect(() => {
    fetchConnections();
  }, [fetchConnections]);

  const handleAvatarChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!ALLOWED_TYPES.includes(file.type)) {
      toast.error('Invalid file type. Only JPG, PNG, and WEBP images are allowed.');
      return;
    }

    if (file.size > MAX_FILE_SIZE) {
      toast.error(`File size exceeds 500 KB. (Your file: ${(file.size / 1024).toFixed(1)} KB)`);
      return;
    }

    setAvatarFile(file);
    setAvatarPreview(URL.createObjectURL(file));
    toast.success('Image selected! Click "Save Changes" to apply.');
  };

  const handleRemoveAvatar = async () => {
    setAvatarFile(null);
    setAvatarPreview(null);
    try {
      await API.put('/auth/profile', { avatar_url: null });
      toast.success('Avatar removed!');
      refreshProfile();
    } catch {
      toast.error('Failed to remove avatar.');
    }
  };

  const handleUpdateProfile = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      const data = new FormData();
      data.append('name', formData.name);
      data.append('bio', formData.bio);
      data.append('skills', formData.skills);
      data.append('phone', formData.phone);
      if (avatarFile) {
        data.append('avatar', avatarFile);
      }

      const res = await API.put('/auth/profile', data, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });

      if (res.data.success) {
        toast.success('Profile updated successfully!');
        setAvatarFile(null);
        refreshProfile();
      }
    } catch (err) {
      console.error('Profile update error:', err);
      toast.error('Failed to update profile.');
    } finally {
      setLoading(false);
    }
  };

  const handleSavePrivacy = async () => {
    setPrivacyLoading(true);
    try {
      const res = await API.put('/auth/privacy', {
        is_public: isPublic,
        privacy_settings: privacySettings,
      });

      if (res.data.success) {
        toast.success('Privacy settings saved!');
        refreshProfile();
      }
    } catch (err) {
      console.error('Save privacy error:', err);
      toast.error('Failed to save privacy settings.');
    } finally {
      setPrivacyLoading(false);
    }
  };

  const handleRespondFollowRequest = async (connectionId, action) => {
    try {
      const res = await API.post(`/users/connections/${connectionId}/respond`, { action });
      if (res.data.success) {
        toast.success(action === 'ACCEPT' ? 'Follow request accepted!' : 'Follow request declined.');
        fetchConnections();
      }
    } catch (err) {
      console.error('Respond follow request error:', err);
      toast.error('Failed to respond to follow request.');
    }
  };

  return (
    <div className="space-y-5 sm:space-y-6 animate-fade-in max-w-4xl lg:max-w-5xl xl:max-w-6xl mx-auto px-3 sm:px-4 lg:px-6 xl:px-0 pb-24 md:pb-6">
      {/* Header Banner */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 sm:gap-4">
        <div className="min-w-0">
          <h1 className="text-xl sm:text-2xl lg:text-3xl font-extrabold text-slate-900 tracking-tight flex items-center gap-2 sm:gap-2.5">
            <User className="w-6 h-6 sm:w-7 sm:h-7 text-[#3f6212] shrink-0" />
            <span className="truncate">Account & Privacy Settings</span>
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 font-medium mt-1">
            Manage your personal details, profile picture, privacy controls & follow requests
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[280px_1fr] xl:grid-cols-[320px_1fr] gap-4 sm:gap-5 lg:gap-6">
        {/* Left Column: Avatar & Quick Info */}
        <div className="space-y-4 sm:space-y-6 lg:sticky lg:top-6 lg:self-start">
          <div className="ws-card p-5 sm:p-6 text-center space-y-4">
            <div className="relative w-24 h-24 sm:w-28 sm:h-28 mx-auto group">
              <div className="w-24 h-24 sm:w-28 sm:h-28 rounded-full bg-slate-900 text-white font-black text-2xl sm:text-3xl flex items-center justify-center shadow-xl overflow-hidden">
                {avatarPreview ? (
                  <img src={avatarPreview} alt="Avatar" className="w-full h-full object-cover" />
                ) : (
                  user?.name?.charAt(0)?.toUpperCase() || 'U'
                )}
              </div>

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="absolute bottom-0 right-0 p-2 rounded-full bg-[#a3e635] text-slate-950 shadow-md hover:scale-110 transition"
                title="Upload Photo"
              >
                <Camera className="w-4 h-4" />
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="hidden"
                onChange={handleAvatarChange}
              />
            </div>

            <div className="min-w-0">
              <h2 className="text-base sm:text-lg font-black text-slate-900 truncate">{user?.name}</h2>
              <p className="text-xs font-mono font-bold text-slate-500 truncate">@{user?.username}</p>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-2 pt-2">
              <span className={`ws-badge ${isPublic ? 'ws-badge-neon' : 'ws-badge-gray'}`}>
                {isPublic ? 'Public Profile' : 'Private Profile'}
              </span>
              <span className="ws-badge ws-badge-dark">{role}</span>
            </div>

            {avatarPreview && (
              <button
                onClick={handleRemoveAvatar}
                className="text-xs font-extrabold text-red-600 hover:underline flex items-center justify-center gap-1 mx-auto"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Remove photo
              </button>
            )}
          </div>

          {/* Pending Follow Requests */}
          {connectionsData.pendingRequests.length > 0 && (
            <div className="ws-card p-4 sm:p-5 space-y-3 bg-amber-50/60 border-amber-200">
              <div className="flex items-center justify-between">
                <span className="text-xs font-extrabold text-amber-900 uppercase tracking-wider flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                  <span>Follow Requests</span>
                </span>
                <span className="text-[10px] font-bold bg-amber-200 text-amber-900 px-2 py-0.5 rounded-full shrink-0">
                  {connectionsData.pendingRequests.length}
                </span>
              </div>

              <div className="space-y-2">
                {connectionsData.pendingRequests.map(req => (
                  <div key={req.connectionId} className="p-3 rounded-xl bg-white border border-amber-200/80 flex items-center justify-between gap-2">
                    <div className="min-w-0 text-xs">
                      <p className="font-extrabold text-slate-900 truncate">{req.name}</p>
                      <p className="text-[10px] text-slate-500 font-mono truncate">@{req.username}</p>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        onClick={() => handleRespondFollowRequest(req.connectionId, 'ACCEPT')}
                        className="p-1.5 rounded-lg bg-[#a3e635] text-slate-900 font-bold hover:bg-[#8fd424] transition"
                        title="Accept"
                      >
                        <Check className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => handleRespondFollowRequest(req.connectionId, 'REJECT')}
                        className="p-1.5 rounded-lg bg-slate-100 text-slate-600 font-bold hover:bg-slate-200 transition"
                        title="Decline"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Right Column: Edit Details & Privacy Controls */}
        <div className="space-y-4 sm:space-y-6 min-w-0">
          {/* Personal Details — settings-row layout */}
          <SectionCard icon={User} title="Personal Details" formId="profile-form" onSubmit={handleUpdateProfile}>
            <SettingsRow label="Full Name" htmlFor="profile-name">
              <input
                id="profile-name"
                type="text"
                value={formData.name}
                onChange={e => setFormData({ ...formData, name: e.target.value })}
                className="ws-input max-w-md"
                required
              />
            </SettingsRow>

            <SettingsRow label="Phone Number" htmlFor="profile-phone">
              <input
                id="profile-phone"
                type="text"
                value={formData.phone}
                onChange={e => setFormData({ ...formData, phone: e.target.value })}
                placeholder="+1 (555) 000-0000"
                className="ws-input max-w-md"
              />
            </SettingsRow>

            <SettingsRow label="Bio / Headline" description="A short line about what you do" htmlFor="profile-bio">
              <textarea
                id="profile-bio"
                rows={3}
                value={formData.bio}
                onChange={e => setFormData({ ...formData, bio: e.target.value })}
                placeholder="Senior Full-Stack Architect specializing in React, Node & Supabase..."
                className="ws-input resize-none max-w-md"
              />
            </SettingsRow>

            <SettingsRow label="Skills" description="Comma-separated list" htmlFor="profile-skills">
              <input
                id="profile-skills"
                type="text"
                value={formData.skills}
                onChange={e => setFormData({ ...formData, skills: e.target.value })}
                placeholder="React, Node.js, PostgreSQL, Tailwind, Supabase"
                className="ws-input max-w-md"
              />
            </SettingsRow>

            <div className="pt-5 flex justify-stretch sm:justify-end">
              <button
                type="submit"
                form="profile-form"
                disabled={loading}
                className="ws-btn-primary py-2.5 px-6 text-xs disabled:opacity-50 w-full sm:w-auto justify-center"
              >
                <Save className="w-4 h-4" />
                <span>{loading ? 'Saving...' : 'Save Profile Changes'}</span>
              </button>
            </div>
          </SectionCard>

          {/* Privacy Controls — settings-row layout */}
          <SectionCard icon={Lock} title="Privacy & Visibility" subtitle="Control who can see your profile and its fields">
            <SettingsRow
              label="Public Profile"
              description={isPublic
                ? 'Anyone can search and follow your profile instantly.'
                : 'People must send a follow request for you to approve.'}
            >
              <button
                type="button"
                onClick={() => setIsPublic(v => !v)}
                className={`w-12 h-6 rounded-full p-1 transition-colors duration-300 shrink-0 ${
                  isPublic ? 'bg-[#a3e635]' : 'bg-slate-300'
                }`}
              >
                <div className={`w-4 h-4 rounded-full bg-slate-900 transition-transform duration-300 ${
                  isPublic ? 'translate-x-6' : 'translate-x-0'
                }`} />
              </button>
            </SettingsRow>

            {PRIVACY_TOGGLES.map(item => (
              <SettingsRow key={item.key} label={item.label} description={item.description}>
                <label className="inline-flex items-center gap-2 cursor-pointer w-fit">
                  <input
                    type="checkbox"
                    checked={privacySettings[item.key] || false}
                    onChange={e => setPrivacySettings({ ...privacySettings, [item.key]: e.target.checked })}
                    className="w-4 h-4 accent-[#a3e635] rounded shrink-0"
                  />
                  <span className="text-xs font-bold text-slate-500">Hide from non-followers</span>
                </label>
              </SettingsRow>
            ))}

            <div className="pt-5 flex justify-stretch sm:justify-end">
              <button
                type="button"
                onClick={handleSavePrivacy}
                disabled={privacyLoading}
                className="px-5 py-2 rounded-full bg-slate-900 hover:bg-slate-800 text-white font-extrabold text-xs transition shadow-xs disabled:opacity-50 w-full sm:w-auto"
              >
                {privacyLoading ? 'Saving Settings...' : 'Save Privacy Controls'}
              </button>
            </div>
          </SectionCard>
        </div>
      </div>
    </div>
  );
}