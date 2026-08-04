import React, { useState, useEffect, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import API from '../services/api';
import {
  User, Lock, UserPlus, UserCheck, Clock,
  Building2, Sparkles, Shield, ArrowLeft, Mail, Check, X, BadgeCheck
} from 'lucide-react';
import toast from 'react-hot-toast';
import { ProfileSkeleton } from '../components/SkeletonLoader';

export default function PublicProfile() {
  const { username } = useParams();
  const { user: currentUser } = useAuth();
  const navigate = useNavigate();

  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);

  const fetchUserProfile = useCallback(async () => {
    try {
      const res = await API.get(`/users/${username}`);
      if (res.data.success) {
        setProfile(res.data.profile);
      }
    } catch (err) {
      console.error('Fetch public profile error:', err);
      toast.error('User profile not found.');
    } finally {
      setLoading(false);
    }
  }, [username]);

  useEffect(() => {
    setLoading(true);
    fetchUserProfile();
  }, [fetchUserProfile]);

  const handleFollowToggle = async () => {
    if (!profile) return;
    setActionLoading(true);

    try {
      if (profile.connection_status === 'FOLLOWING' || profile.connection_status === 'ACCEPTED' || profile.connection_status === 'PENDING') {
        // Unfollow
        const res = await API.delete(`/users/${profile.id}/unfollow`);
        if (res.data.success) {
          toast.success('Unfollowed user.');
          setProfile(prev => ({
            ...prev,
            connection_status: 'NONE',
            followers_count: Math.max(0, (prev.followers_count || 1) - 1),
          }));
        }
      } else {
        // Follow / Request
        const res = await API.post(`/users/${profile.id}/follow`);
        if (res.data.success) {
          toast.success(res.data.message);
          setProfile(prev => ({
            ...prev,
            connection_status: res.data.status,
            followers_count: res.data.status === 'FOLLOWING' ? (prev.followers_count || 0) + 1 : prev.followers_count,
          }));
        }
      }
    } catch (err) {
      console.error('Follow toggle error:', err);
      toast.error(err.response?.data?.message || 'Failed to update follow state.');
    } finally {
      setActionLoading(false);
    }
  };

  if (loading) {
    return <ProfileSkeleton />;
  }

  if (!profile) {
    return (
      <div className="ws-card p-12 text-center space-y-3 max-w-lg mx-auto mt-8">
        <User className="w-12 h-12 text-slate-300 mx-auto" />
        <h2 className="text-lg font-extrabold text-slate-900">User Not Found</h2>
        <p className="text-xs text-slate-500 font-medium">The requested username @{username} does not exist on WorkSphere.</p>
        <button onClick={() => navigate('/dashboard')} className="ws-btn-primary py-2 px-4 text-xs mt-2">
          Back to Dashboard
        </button>
      </div>
    );
  }

  const isSelf = profile.isSelf;
  const isFollowing = profile.connection_status === 'FOLLOWING' || profile.connection_status === 'ACCEPTED';
  const isPending = profile.connection_status === 'PENDING';

  // Safely parse skills whether string, array, or null
  const skillsList = typeof profile.skills === 'string'
    ? profile.skills.split(',').map(s => s.trim()).filter(Boolean)
    : (Array.isArray(profile.skills) ? profile.skills : []);

  return (
    <div className="space-y-6 animate-fade-in max-w-4xl mx-auto">
      {/* Back button */}
      <button
        onClick={() => navigate(-1)}
        className="flex items-center gap-2 text-xs font-extrabold text-slate-600 hover:text-slate-900 transition"
      >
        <ArrowLeft className="w-4 h-4" />
        <span>Back</span>
      </button>

      {/* Main Profile Header Card */}
      <div className="ws-card p-6 sm:p-8 space-y-6">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
          <div className="flex items-center gap-4">
            <div className="w-20 h-20 rounded-full bg-slate-900 text-white font-black text-2xl flex items-center justify-center shadow-lg overflow-hidden shrink-0">
              {profile.avatar_url ? (
                <img src={profile.avatar_url} alt="" className="w-full h-full object-cover" />
              ) : (
                profile.name?.charAt(0)?.toUpperCase() || 'U'
              )}
            </div>

            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">{profile.name}</h1>
                {profile.is_public ? (
                  <span className="ws-badge ws-badge-neon text-[9px]">Public Profile</span>
                ) : (
                  <span className="ws-badge ws-badge-gray text-[9px] flex items-center gap-1">
                    <Lock className="w-3 h-3 text-slate-500" />
                    Private
                  </span>
                )}
              </div>

              <p className="text-xs font-mono font-bold text-slate-500">@{profile.username}</p>

              <div className="flex items-center gap-4 pt-2 text-xs font-bold text-slate-700">
                <span><strong className="text-slate-900">{profile.followers_count}</strong> Followers</span>
                <span><strong className="text-slate-900">{profile.following_count}</strong> Following</span>
              </div>
            </div>
          </div>

          {/* Action Button */}
          {!isSelf && (
            <button
              onClick={handleFollowToggle}
              disabled={actionLoading}
              className={`px-6 py-2.5 rounded-full text-xs font-extrabold flex items-center gap-2 transition shadow-xs disabled:opacity-50 ${
                isFollowing
                  ? 'bg-slate-100 text-slate-700 hover:bg-red-50 hover:text-red-600 hover:border-red-200 border border-slate-200'
                  : isPending
                  ? 'bg-amber-100 text-amber-800 border border-amber-200'
                  : 'ws-btn-primary'
              }`}
            >
              {isFollowing ? (
                <>
                  <UserCheck className="w-4 h-4 text-[#3f6212]" />
                  <span>Following</span>
                </>
              ) : isPending ? (
                <>
                  <Clock className="w-4 h-4 text-amber-700" />
                  <span>Requested</span>
                </>
              ) : (
                <>
                  <UserPlus className="w-4 h-4" />
                  <span>{profile.is_public ? 'Follow' : 'Request to Follow'}</span>
                </>
              )}
            </button>
          )}
        </div>

        {/* Private Lock Notice if profile is private & viewer is not follower */}
        {!profile.canViewFull && (
          <div className="p-6 rounded-2xl bg-slate-50 border border-slate-200 text-center space-y-2">
            <Lock className="w-8 h-8 text-slate-400 mx-auto" />
            <h3 className="text-sm font-extrabold text-slate-900">This Account is Private</h3>
            <p className="text-xs text-slate-500 max-w-md mx-auto font-medium">
              Follow this user to see their full profile details, bio, skills, and contact information.
            </p>
          </div>
        )}

        {/* Details section if allowed */}
        {profile.canViewFull && (
          <div className="space-y-6 pt-4 border-t border-slate-100">
            {/* Bio */}
            {profile.bio && (
              <div className="space-y-1">
                <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">About</span>
                <p className="text-xs text-slate-700 font-medium leading-relaxed">{profile.bio}</p>
              </div>
            )}

            {/* Skills */}
            {skillsList.length > 0 && (
              <div className="space-y-2">
                <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">Skills & Expertise</span>
                <div className="flex flex-wrap gap-1.5">
                  {skillsList.map((skill, i) => (
                    <span key={i} className="px-3 py-1 rounded-xl bg-slate-100 text-slate-800 font-bold text-xs">
                      {typeof skill === 'string' ? skill : String(skill)}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {/* Shared Workspaces */}
            {profile.sharedCompanies?.length > 0 && (
              <div className="space-y-2">
                <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">Mutual Workspaces</span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {profile.sharedCompanies.map((c) => (
                    <div
                      key={c.id}
                      onClick={() => navigate(`/companies/${c.id}`)}
                      className="p-3 rounded-2xl bg-slate-50 border border-slate-200/60 flex items-center gap-3 cursor-pointer hover:bg-slate-100 transition"
                    >
                      <div className="relative shrink-0">
                        <div className="w-8 h-8 rounded-full bg-slate-900 text-white font-bold text-xs flex items-center justify-center overflow-hidden">
                          {c.logo ? (
                            <img src={c.logo} alt="" className="w-full h-full object-cover" />
                          ) : (
                            c.name?.charAt(0)
                          )}
                        </div>
                        {c.is_verified && (
                          <span className="absolute -bottom-1 -right-1 bg-white rounded-full p-px">
                            <BadgeCheck className="w-3 h-3 text-emerald-500" />
                          </span>
                        )}
                      </div>
                      <div className="min-w-0 text-xs flex-1">
                        <div className="flex items-center gap-1">
                          <p className="font-extrabold text-slate-900 truncate">{c.name}</p>
                        </div>
                        <p className="text-[10px] text-slate-500 font-semibold">{c.role}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
