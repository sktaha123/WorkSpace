import Avatar from '../components/ui/Avatar';
import PageHeader from '../components/PageHeader';
import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useAuth } from '../context/AuthContext';
import { usePermissions } from '../hooks/usePermissions';
import API from '../services/api';
import {
  Camera, ExternalLink
} from 'lucide-react';
import { Link } from 'react-router-dom';
import SettingsLayout, { SettingsSection, SettingsRow } from '../components/settings/SettingsLayout';
import { EffectsSwitch, ThemeSwitch } from '../components/ui/AppearancePanel';
import { shrinkPhoto } from '../utils/photo';
import toast from 'react-hot-toast';
import useUnsaved from '../hooks/useUnsaved';
import { Spinner } from '../components/Brand';
import ClosedCompanies from '../components/account/ClosedCompanies';
import DeleteAccount from '../components/account/DeleteAccount';

const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const AVATAR_PIXELS = 512 * 512;

const PRIVACY_TOGGLES = [
  { key: 'hide_bio', label: 'Bio', description: 'Hide from people who do not follow me' },
  { key: 'hide_skills', label: 'Skills', description: 'Hide from people who do not follow me' },
  { key: 'hide_phone', label: 'Phone', description: 'Hide from people who do not follow me' },
  { key: 'hide_companies', label: 'Companies you belong to', description: 'Hide from people who do not follow me' },
];

export default function Profile() {
  const { user, closedCompanies, refreshProfile } = useAuth();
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
  const [saved, setSaved] = useState({ formData, isPublic, privacySettings }); // as last saved
  useUnsaved(Boolean(avatarFile) || JSON.stringify(saved) !== JSON.stringify({ formData, isPublic, privacySettings }));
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

  const handleAvatarChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!ALLOWED_TYPES.includes(file.type)) {
      toast.error('Choose a JPG, PNG or WEBP picture.');
      return;
    }

    try {
      const { file: small } = await shrinkPhoto(file, AVATAR_PIXELS);
      setAvatarFile(small);
      setAvatarPreview(URL.createObjectURL(small));
      toast.success('Photo chosen. Save to use it.');
    } catch (err) {
      toast.error(err.message);
    }
  };

  const handleRemoveAvatar = async () => {
    setAvatarFile(null);
    setAvatarPreview(null);
    try {
      await API.put('/auth/profile', { avatar_url: null });
      toast.success('Photo removed');
      refreshProfile();
    } catch {
      toast.error('Could not remove the photo. Try again.');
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
        toast.success('Profile saved');
        setSaved((prev) => ({ ...prev, formData }));
        setAvatarFile(null);
        refreshProfile();
      }
    } catch (err) {
      console.error('Profile update error:', err);
      toast.error(err.response?.data?.message || 'Could not save your profile. Try again.');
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
        toast.success('Privacy settings saved');
        setSaved((prev) => ({ ...prev, isPublic, privacySettings }));
        refreshProfile();
      }
    } catch (err) {
      console.error('Save privacy error:', err);
      toast.error(err.response?.data?.message || 'Could not save that. Try again.');
    } finally {
      setPrivacyLoading(false);
    }
  };

  const handleRespondFollowRequest = async (connectionId, action) => {
    try {
      const res = await API.post(`/users/connections/${connectionId}/respond`, { action });
      if (res.data.success) {
        toast.success(action === 'ACCEPT' ? 'Follow request accepted' : 'Follow request declined');
        fetchConnections();
      }
    } catch (err) {
      console.error('Respond follow request error:', err);
      toast.error('Could not save your answer. Try again.');
    }
  };

  const requests = connectionsData.pendingRequests;
  const sections = [
    ...(requests.length ? [{ id: 'requests', label: 'Follow requests', hint: `${requests.length} waiting for you` }] : []),
    { id: 'details', label: 'Your details', hint: 'Photo, name, phone and skills' },
    { id: 'privacy', label: 'Who can see it', hint: isPublic ? 'Anyone can find you' : 'Only people you approve' },
    { id: 'appearance', label: 'Appearance', hint: 'Dark or light, and effects' },
    ...(closedCompanies.length ? [{ id: 'closed', label: 'Closed companies', hint: 'Open one again' }] : []),
    { id: 'delete', label: 'Delete my account', hint: 'You leave Goalstrand' },
  ];

  return (
    <div className="mx-auto w-full max-w-5xl space-y-6 px-4 py-4 sm:space-y-8 sm:px-6 sm:py-6 lg:px-8">
      <SettingsLayout sections={sections} header={(
      <PageHeader
        title="Your profile"
        description="Your details, and who is allowed to see them."
        actions={user?.username && (
          <Link to={`/users/${user.username}`} className="ws-btn-secondary">
            <ExternalLink className="h-4 w-4" /> View profile
          </Link>
        )}
      />
      )}>
        {requests.length > 0 && (
          <SettingsSection id="requests" title={`Follow requests (${requests.length})`} description="These people asked to follow you.">
            {requests.map((req) => (
              <div key={req.connectionId} className="flex items-center gap-3 px-4 py-3 sm:px-5">
                <Avatar name={req.name} src={req.avatar_url} size="md" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-fg">{req.name}</p>
                  <p className="truncate text-xs text-fg-3">@{req.username}</p>
                </div>
                <button type="button" onClick={() => handleRespondFollowRequest(req.connectionId, 'REJECT')} className="ws-btn-secondary">Decline</button>
                <button type="button" onClick={() => handleRespondFollowRequest(req.connectionId, 'ACCEPT')} className="ws-btn-primary">Accept</button>
              </div>
            ))}
          </SettingsSection>
        )}

        <form id="profile-form" onSubmit={handleUpdateProfile}>
          <SettingsSection
            id="details"
            title="Your details"
            description={`@${user?.username} · ${String(role).charAt(0) + String(role).slice(1).toLowerCase()}`}
            footer={(
              <button type="submit" disabled={loading} className="ws-btn-primary">
                {loading ? <><Spinner className="w-4" /> Saving…</> : 'Save details'}
              </button>
            )}
          >
            <SettingsRow label="Photo" description="JPG, PNG or WEBP. Large photos are made smaller.">
              <div className="flex flex-wrap items-center gap-3">
                <Avatar name={user?.name} src={avatarPreview} size="xl" />
                <button type="button" onClick={() => fileInputRef.current?.click()} className="ws-btn-secondary">
                  <Camera className="h-4 w-4" /> Change photo
                </button>
                {avatarPreview && (
                  <button type="button" onClick={handleRemoveAvatar} className="rounded-lg px-2 py-1.5 text-sm text-bad hover:bg-bad-soft">Remove</button>
                )}
                <input ref={fileInputRef} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={handleAvatarChange} />
              </div>
            </SettingsRow>
            <SettingsRow label="Name" htmlFor="profile-name">
              <input id="profile-name" type="text" required value={formData.name} onChange={(e) => setFormData({ ...formData, name: e.target.value })} className="ws-input max-w-md" />
            </SettingsRow>
            <SettingsRow label="Phone" htmlFor="profile-phone">
              <input id="profile-phone" type="tel" value={formData.phone} onChange={(e) => setFormData({ ...formData, phone: e.target.value })} placeholder="+91 98765 43210" className="ws-input max-w-md" />
            </SettingsRow>
            <SettingsRow label="Bio" description="A short line about what you do." htmlFor="profile-bio">
              <textarea id="profile-bio" rows={3} value={formData.bio} onChange={(e) => setFormData({ ...formData, bio: e.target.value })} className="ws-input max-w-md resize-none" />
            </SettingsRow>
            <SettingsRow label="Skills" description="Separate them with commas." htmlFor="profile-skills">
              <input id="profile-skills" type="text" value={formData.skills} onChange={(e) => setFormData({ ...formData, skills: e.target.value })} placeholder="Wiring, driving, accounts" className="ws-input max-w-md" />
            </SettingsRow>
          </SettingsSection>
        </form>

        <SettingsSection
          id="privacy"
          title="Who can see it"
          footer={(
            <button type="button" onClick={handleSavePrivacy} disabled={privacyLoading} className="ws-btn-primary">
              {privacyLoading ? <><Spinner className="w-4" /> Saving…</> : 'Save privacy'}
            </button>
          )}
        >
          <SettingsRow label="Public profile" description={isPublic ? 'Anyone can find you and follow straight away.' : 'People send a request that you approve.'}>
            <button
              type="button"
              role="switch"
              aria-checked={isPublic}
              aria-label="Public profile"
              onClick={() => setIsPublic((v) => !v)}
              className={`h-6 w-11 rounded-full p-1 transition-colors ${isPublic ? 'bg-accent' : 'bg-surface-3'}`}
            >
              <span className={`block h-4 w-4 rounded-full transition-transform ${isPublic ? 'translate-x-5 bg-accent-fg' : 'bg-white'}`} />
            </button>
          </SettingsRow>
          {PRIVACY_TOGGLES.map((item) => (
            <SettingsRow key={item.key} label={item.label}>
              <label className="flex w-fit cursor-pointer items-center gap-2.5 py-1 text-sm text-fg-2">
                <input
                  type="checkbox"
                  checked={privacySettings[item.key] || false}
                  onChange={(e) => setPrivacySettings({ ...privacySettings, [item.key]: e.target.checked })}
                  className="h-4 w-4 shrink-0 accent-accent"
                />
                {item.description}
              </label>
            </SettingsRow>
          ))}
        </SettingsSection>

        <SettingsSection id="appearance" title="Appearance" description="Applies to this browser only, as soon as you choose.">
          <SettingsRow label="Theme">
            <div><ThemeSwitch /></div>
          </SettingsRow>
          <SettingsRow label="Background effects" description="The moving aurora and see-through panels. Turn off for a plain, still background.">
            <div><EffectsSwitch /></div>
          </SettingsRow>
        </SettingsSection>

        {closedCompanies.length > 0 && <SettingsSection id="closed" title="Closed companies"><ClosedCompanies /></SettingsSection>}
        <DeleteAccount />
      </SettingsLayout>
    </div>
  );
}
