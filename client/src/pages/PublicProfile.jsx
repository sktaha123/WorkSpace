import Avatar from '../components/ui/Avatar';
import React, { useState, useCallback } from 'react';
import { Link, useParams, useNavigate } from 'react-router-dom';
import API from '../services/api';
import {
  Lock, UserPlus, UserCheck, Clock, ArrowLeft, BadgeCheck
} from 'lucide-react';
import toast from 'react-hot-toast';
import useLoad from '../hooks/useLoad';
import LoadFailed from '../components/LoadFailed';
import { ProfileSkeleton, SkeletonBody } from '../components/SkeletonLoader';

/** One person. As a page of its own, or beside the list of people: then `name` says who. */
export default function PublicProfile({ name }) {
  const params = useParams();
  const username = name || params.username;
  const navigate = useNavigate();

  const [profile, setProfile] = useState(null);
  const [actionLoading, setActionLoading] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await API.get(`/users/${username}`);
      return () => setProfile(res.data.profile);
    } catch (err) {
      if (err.response?.status === 404) return () => setProfile(null);
      throw err;
    }
  }, [username]);
  const { loading, failed, reload } = useLoad(load);

  const handleFollowToggle = async () => {
    if (!profile) return;
    setActionLoading(true);

    try {
      if (profile.connection_status === 'FOLLOWING' || profile.connection_status === 'ACCEPTED' || profile.connection_status === 'PENDING') {
        // Unfollow
        const res = await API.delete(`/users/${profile.id}/unfollow`);
        if (res.data.success) {
          toast.success(profile.connection_status === 'PENDING' ? 'Request taken back' : `You no longer follow ${profile.name || profile.username}`);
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
      toast.error(err.response?.data?.message || 'Could not save that. Try again.');
    } finally {
      setActionLoading(false);
    }
  };

  if (loading) {
    return name ? <SkeletonBody rows={3} /> : <ProfileSkeleton />;
  }
  if (failed) return <LoadFailed onRetry={reload} />;

  if (!profile) {
    return (
      <div className="mx-auto max-w-md px-4 py-12 text-center">
        <p className="text-base font-semibold text-fg">Person not found</p>
        <p className="mt-1 text-sm text-fg-3">There is no one with the username @{username}.</p>
        {!name && <button type="button" onClick={() => navigate('/dashboard')} className="ws-btn-primary mt-4">Back to Home</button>}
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
    <div className={name ? 'space-y-6' : 'mx-auto w-full max-w-3xl space-y-6 px-4 py-4 sm:space-y-8 sm:px-6 sm:py-6 lg:px-8'}>
      {!name && <button type="button" onClick={() => navigate(-1)} className="max-lg:hidden inline-flex items-center gap-1.5 text-xs text-fg-3 hover:text-fg">
        <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Back
      </button>}

      <header className="flex flex-wrap items-center gap-4">
        <Avatar name={profile.name} src={profile.avatar_url} size={name ? 'xl' : '2xl'} />
        <div className="min-w-0 flex-1">
          <h1 className={`break-words font-display font-medium ${name ? 'text-2xl' : 'text-4xl'} leading-[1.1] tracking-[-0.025em] text-fg`}>{profile.name}</h1>
          <p className="text-sm text-fg-3">@{profile.username}{!profile.is_public && ' · Private account'}</p>
          <p className="mt-1 text-sm text-fg-2">
            <strong className="font-semibold text-fg">{profile.followers_count}</strong> followers
            <span className="mx-2 text-fg-3">·</span>
            <strong className="font-semibold text-fg">{profile.following_count}</strong> following
          </p>
        </div>
        {!isSelf && (
          <button type="button" onClick={handleFollowToggle} disabled={actionLoading} className={`max-sm:w-full ${isFollowing || isPending ? 'ws-btn-secondary' : 'ws-btn-primary'}`}>
            {isFollowing ? <><UserCheck className="h-4 w-4" /> Following</>
              : isPending ? <><Clock className="h-4 w-4" /> Requested</>
                : <><UserPlus className="h-4 w-4" /> {profile.is_public ? 'Follow' : 'Request to follow'}</>}
          </button>
        )}
      </header>

      {!profile.canViewFull && (
        <div className="ws-section p-8 text-center">
          <Lock className="mx-auto h-6 w-6 text-fg-3" />
          <p className="mt-2 text-sm font-semibold text-fg">This account is private</p>
          <p className="mt-1 text-sm text-fg-3">Follow them to see their bio and skills.</p>
        </div>
      )}

      {profile.canViewFull && (
        <div className="ws-section divide-y divide-line">
          <section className="p-4 sm:p-5">
            <h2 className="text-sm font-semibold text-fg">About</h2>
            <p className="mt-2 text-sm leading-relaxed text-fg-2">{profile.bio || 'Nothing written yet.'}</p>
          </section>
          {skillsList.length > 0 && (
            <section className="p-4 sm:p-5">
              <h2 className="text-sm font-semibold text-fg">Skills</h2>
              <ul className="mt-2 flex flex-wrap gap-1.5">
                {skillsList.map((skill, i) => <li key={i} className="ws-badge ws-badge-gray">{String(skill)}</li>)}
              </ul>
            </section>
          )}
          {profile.sharedCompanies?.length > 0 && (
            <section className="p-4 sm:p-5">
              <h2 className="text-sm font-semibold text-fg">{isSelf ? 'Your companies' : 'Companies you are both in'}</h2>
              <ul className="mt-2 grid gap-2 sm:grid-cols-2">
                {profile.sharedCompanies.map((c) => (
                  <li key={c.id}>
                    <Link to={`/companies/${c.id}`} className="flex items-center gap-3 rounded-lg border border-line p-2.5 transition-colors hover:border-line-strong">
                      <Avatar name={c.name} src={c.logo} size="md" square />
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center gap-1">
                          <span className="truncate text-sm text-fg">{c.name}</span>
                          {c.is_verified && <BadgeCheck className="h-3.5 w-3.5 shrink-0 text-ok" aria-label="Verified" />}
                        </span>
                        <span className="block text-xs capitalize text-fg-3">{c.role?.toLowerCase()}</span>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      )}
    </div>
  );
}
