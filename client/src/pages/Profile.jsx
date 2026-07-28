import React, { useState, useRef } from 'react';
import { useAuth } from '../context/AuthContext';
import { usePermissions } from '../hooks/usePermissions';
import API from '../services/api';
import { User, Save, Mail, Phone, Tag, FileText, Camera, Shield, Building, Trash2, Upload } from 'lucide-react';
import toast from 'react-hot-toast';

const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_FILE_SIZE = 500 * 1024; // 500 KB

export default function Profile() {
  const { user, activeCompany, companies, refreshProfile } = useAuth();
  const { role } = usePermissions();

  const [formData, setFormData] = useState({
    name: user?.name || '',
    bio: user?.bio || '',
    skills: user?.skills || '',
    phone: user?.phone || '',
  });

  const [avatarFile, setAvatarFile] = useState(null);
  const [avatarPreview, setAvatarPreview] = useState(user?.avatar_url || null);
  const [loading, setLoading] = useState(false);
  const fileInputRef = useRef(null);

  const handleAvatarChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // Validate type
    if (!ALLOWED_TYPES.includes(file.type)) {
      toast.error('Invalid file type. Only JPG, PNG, and WEBP images are allowed.');
      return;
    }

    // Validate size (< 500 KB)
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
      toast.error(err.response?.data?.message || 'Failed to update profile.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6 animate-fade-in">
      {/* Page Title */}
      <div>
        <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight flex items-center gap-2.5">
          <User className="w-7 h-7 text-[#3f6212] shrink-0" />
          <span>My Profile</span>
        </h1>
        <p className="text-xs sm:text-sm text-slate-500 font-medium mt-1">
          Manage your personal details, avatar, contact information, and summary
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left: Identity Card */}
        <div className="lg:col-span-1 space-y-4">
          <div className="ws-card p-6 text-center space-y-4">
            {/* Avatar upload container */}
            <div className="relative w-24 h-24 mx-auto group">
              <div className="w-24 h-24 rounded-3xl bg-slate-900 text-white font-black text-3xl flex items-center justify-center overflow-hidden ring-4 ring-[#a3e635]/30 shadow-md">
                {avatarPreview ? (
                  <img src={avatarPreview} alt={user?.name} className="w-full h-full object-cover" />
                ) : (
                  user?.name?.charAt(0)?.toUpperCase() || 'U'
                )}
              </div>

              {/* Upload Overlay Button */}
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="absolute inset-0 bg-slate-900/60 rounded-3xl flex items-center justify-center text-white opacity-0 group-hover:opacity-100 transition-opacity"
                title="Change Avatar"
              >
                <Camera className="w-6 h-6" />
              </button>

              <input
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={handleAvatarChange}
                className="hidden"
              />
            </div>

            {/* Avatar controls */}
            <div className="flex items-center justify-center gap-2 text-xs">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="text-[#3f6212] font-bold hover:underline flex items-center gap-1"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>Upload</span>
              </button>
              {avatarPreview && (
                <>
                  <span className="text-slate-300">•</span>
                  <button
                    type="button"
                    onClick={handleRemoveAvatar}
                    className="text-red-600 font-bold hover:underline flex items-center gap-1"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Remove</span>
                  </button>
                </>
              )}
            </div>

            <div>
              <h2 className="font-extrabold text-slate-900 text-lg leading-tight">{user?.name || 'User'}</h2>
              <p className="text-xs text-slate-500 font-medium mt-0.5">@{user?.username}</p>
              <p className="text-xs text-slate-400 mt-0.5">{user?.email}</p>
            </div>

            {/* Role Badge */}
            <div className="flex items-center justify-center gap-2">
              <span className="ws-badge ws-badge-neon">{role || 'Member'}</span>
            </div>
          </div>

          {/* Workspace Info */}
          {activeCompany && (
            <div className="ws-card p-5 space-y-3">
              <h3 className="text-xs font-extrabold text-slate-700 uppercase tracking-wider flex items-center gap-2">
                <Building className="w-4 h-4 text-[#3f6212]" />
                Active Workspace
              </h3>
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl flex items-center justify-center font-black text-sm bg-slate-900 text-white shrink-0">
                  {activeCompany.name?.charAt(0).toUpperCase()}
                </div>
                <div>
                  <p className="font-bold text-slate-900 text-sm">{activeCompany.name}</p>
                  <p className="text-[10px] font-mono text-slate-500">ID: {activeCompany.unique_id}</p>
                </div>
              </div>
            </div>
          )}

          {/* Account Info */}
          <div className="ws-card p-5 space-y-3">
            <h3 className="text-xs font-extrabold text-slate-700 uppercase tracking-wider flex items-center gap-2">
              <Shield className="w-4 h-4 text-[#3f6212]" />
              Account Info
            </h3>
            <div className="space-y-2 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-slate-500">System Role</span>
                <span className="font-bold text-slate-900">{user?.system_role || 'USER'}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-500">User ID</span>
                <span className="font-mono text-slate-400 text-[10px]">{user?.id?.slice(0, 12)}…</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-500">Workspaces</span>
                <span className="font-bold text-slate-900">{companies.length}</span>
              </div>
            </div>
          </div>
        </div>

        {/* Right: Edit Form */}
        <div className="lg:col-span-2">
          <form onSubmit={handleUpdateProfile} className="ws-card p-6 sm:p-8 space-y-5">
            <div>
              <h3 className="text-base font-extrabold text-slate-900">Personal Information</h3>
              <p className="text-xs text-slate-500 mt-0.5">Update your contact details, skills, and summary</p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1">
                <label className="block text-xs text-slate-700 font-bold uppercase tracking-wide">
                  <span className="flex items-center gap-1.5">
                    <User className="w-3.5 h-3.5 text-slate-400" />
                    Full Name
                  </span>
                </label>
                <input
                  type="text"
                  value={formData.name}
                  onChange={e => setFormData({ ...formData, name: e.target.value })}
                  className="ws-input w-full text-sm"
                  placeholder="Your full name"
                />
              </div>

              <div className="space-y-1">
                <label className="block text-xs text-slate-700 font-bold uppercase tracking-wide">
                  <span className="flex items-center gap-1.5">
                    <Phone className="w-3.5 h-3.5 text-slate-400" />
                    Phone Number
                  </span>
                </label>
                <input
                  type="text"
                  value={formData.phone}
                  onChange={e => setFormData({ ...formData, phone: e.target.value })}
                  className="ws-input w-full text-sm"
                  placeholder="+1 555-0199"
                />
              </div>
            </div>

            {/* Email (read-only) */}
            <div className="space-y-1">
              <label className="block text-xs text-slate-700 font-bold uppercase tracking-wide">
                <span className="flex items-center gap-1.5">
                  <Mail className="w-3.5 h-3.5 text-slate-400" />
                  Email Address <span className="text-slate-400 font-normal normal-case">(read-only)</span>
                </span>
              </label>
              <input
                type="email"
                value={user?.email || ''}
                readOnly
                className="ws-input w-full text-sm opacity-60 cursor-not-allowed bg-slate-50"
              />
            </div>

            {/* Skills */}
            <div className="space-y-1">
              <label className="block text-xs text-slate-700 font-bold uppercase tracking-wide">
                <span className="flex items-center gap-1.5">
                  <Tag className="w-3.5 h-3.5 text-slate-400" />
                  Technical Skills
                </span>
              </label>
              <input
                type="text"
                value={formData.skills}
                onChange={e => setFormData({ ...formData, skills: e.target.value })}
                className="ws-input w-full text-sm"
                placeholder="React, Node.js, PostgreSQL, Docker..."
              />
              <p className="text-[10px] text-slate-400 mt-1">Comma-separated list of your technical skills</p>
            </div>

            {/* Bio */}
            <div className="space-y-1">
              <label className="block text-xs text-slate-700 font-bold uppercase tracking-wide">
                <span className="flex items-center gap-1.5">
                  <FileText className="w-3.5 h-3.5 text-slate-400" />
                  Professional Bio
                </span>
              </label>
              <textarea
                rows={4}
                value={formData.bio}
                onChange={e => setFormData({ ...formData, bio: e.target.value })}
                className="ws-input w-full resize-none text-sm"
                placeholder="Full-Stack Engineer building enterprise SaaS platforms..."
              />
            </div>

            {/* Skills preview */}
            {formData.skills && (
              <div className="flex flex-wrap gap-2 pt-1">
                {formData.skills.split(',').map(skill => skill.trim()).filter(Boolean).map(skill => (
                  <span key={skill} className="text-[11px] font-semibold px-2.5 py-1 rounded-full bg-slate-100 text-slate-700 border border-slate-200">
                    {skill}
                  </span>
                ))}
              </div>
            )}

            <div className="pt-2 flex items-center justify-between border-t border-slate-100">
              <p className="text-xs text-slate-400">Max avatar size: 500 KB (JPG, PNG, WEBP)</p>
              <button
                type="submit"
                disabled={loading}
                className="ws-btn-primary py-2.5 px-6 disabled:opacity-70"
              >
                <Save className="w-4 h-4" />
                <span>{loading ? 'Saving...' : 'Save Changes'}</span>
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
