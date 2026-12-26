import Avatar from '../components/ui/Avatar';
import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useAuth } from '../context/AuthContext';
import useLive from '../hooks/useLive';
import { workToday } from '../utils/days';
import useLoad from '../hooks/useLoad';
import LoadFailed from '../components/LoadFailed';
import { usePermissions } from '../hooks/usePermissions';
import API from '../services/api';
import {
  Check, MoreHorizontal, Trash2, Send, Search, UserPlus, X
} from 'lucide-react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import Modal from '../components/Modal';
import toast from 'react-hot-toast';
import { useConfirm } from '../context/confirmStore';
import { RouteSkeleton } from '../components/SkeletonLoader';
import PageHeader from '../components/PageHeader';
import Overview from '../components/phone/Overview';
import Segmented from '../components/ui/Segmented';
import EmptyState from '../components/EmptyState';
import { assignableRoles, roleLabel, OWNER_WARNING } from '../utils/roles';
import { Spinner } from '../components/Brand';
import JoinLink from '../components/people/JoinLink';
import JoinRequests from '../components/people/JoinRequests';

// What each role may do (mirrors hooks/usePermissions.js; the server enforces it).
const ROLES = [
  { id: 'OWNER', can: 'Everything, including roles and company verification.' },
  { id: 'ADMIN', can: 'Manages people, departments, projects and the company profile.' },
  { id: 'MANAGER', can: 'Creates projects and tasks, reviews finished work, decides leave.' },
  { id: 'EMPLOYEE', can: 'Works on their tasks, checks in on key results, marks attendance, asks for leave.' },
];

const getDisplayName = (person, fallback = 'User') => {
  if (!person) return fallback;
  return person.name?.trim() || person.username?.trim() || person.email?.split('@')[0] || fallback;
};

const getHandle = (person, fallback = 'user') => {
  if (!person) return fallback;
  return person.username?.trim() || person.email?.split('@')[0] || fallback;
};

export default function MembersPage() {
  const confirm = useConfirm();
  const { activeCompany, user, userRole, isSuperAdmin } = useAuth();
  const companyId = activeCompany?.id;
  const { canManageMembers, canInviteMembers, canViewAllAttendance } = usePermissions();
  const navigate = useNavigate();
  const location = useLocation();
  const roles = assignableRoles(userRole, isSuperAdmin);

  const [members, setMembers] = useState([]);
  const [pendingInvites, setPendingInvites] = useState([]);
  const [todayAttendance, setTodayAttendance] = useState([]);
  const [managing, setManaging] = useState(null); // phones: the member whose sheet is open

  // Member list filter
  const [memberSearchQuery, setMemberSearchQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState('ALL');

  // Invite panel
  const [showInvitePanel, setShowInvitePanel] = useState(false);
  const [inviteSearch, setInviteSearch] = useState('');
  const [inviteSearchResults, setInviteSearchResults] = useState([]);
  const [inviteSearching, setInviteSearching] = useState(false);
  const [inviteQueue, setInviteQueue] = useState([]); // [{ user, role }]
  const [sendingInvites, setSendingInvites] = useState(false);

  const [removingId, setRemovingId] = useState(null);
  const debounceTimerRef = useRef(null);
  const newestSearch = useRef(''); // a slow older answer never replaces a newer one

  const load = useCallback(async () => {
    const [compRes, attRes] = await Promise.all([
      API.get(`/companies/${companyId}`),
      API.get(`/companies/${companyId}/attendance?date=${workToday()}`),
    ]);
    return () => {
      setMembers(compRes.data.company?.company_members || []);
      setTodayAttendance(attRes.data.attendances || []);
    };
  }, [companyId]);
  const { loading, failed, reload } = useLoad(load, ['company', 'departments', 'attendance']);

  const fetchPendingInvites = useCallback(async () => {
    if (!activeCompany || !canManageMembers) return;
    try {
      const res = await API.get(`/companies/${activeCompany.id}/invitations`);
      if (res.data.success) {
        setPendingInvites(res.data.invitations || []);
      }
    } catch (err) {
      console.error('Error loading invitations:', err);
    }
  }, [activeCompany, canManageMembers]);

  useEffect(() => {
    fetchPendingInvites();
  }, [fetchPendingInvites]);
  useLive(fetchPendingInvites, ['company']);

  // From "Invite your team" on Home.
  const askedToInvite = Boolean(location.state?.invite);
  useEffect(() => {
    if (!askedToInvite) return;
    if (canInviteMembers) setShowInvitePanel(true);
    navigate(location.pathname, { replace: true, state: null });
  }, [askedToInvite]); // eslint-disable-line react-hooks/exhaustive-deps

  // Debounced user search for invite panel
  const handleInviteSearch = (query) => {
    setInviteSearch(query);
    if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
    const trimmed = query?.trim();
    newestSearch.current = trimmed;
    if (!trimmed) { setInviteSearchResults([]); setInviteSearching(false); return; }
    setInviteSearching(true);
    debounceTimerRef.current = setTimeout(async () => {
      try {
        const res = await API.get(`/companies/${activeCompany.id}/search-users?query=${encodeURIComponent(trimmed)}`);
        if (newestSearch.current === trimmed) setInviteSearchResults(res.data.users || []);
      } catch (err) {
        console.error('Invite search error:', err);
      } finally {
        if (newestSearch.current === trimmed) setInviteSearching(false);
      }
    }, 300);
  };

  const addToQueue = (user) => {
    newestSearch.current = '';
    if (inviteQueue.some(q => q.user.id === user.id)) return;
    setInviteQueue(prev => [...prev, { user, role: 'EMPLOYEE' }]);
    setInviteSearch('');
    setInviteSearchResults([]);
  };

  const removeFromQueue = (userId) => setInviteQueue(prev => prev.filter(q => q.user.id !== userId));

  const updateQueueRole = (userId, role) => {
    setInviteQueue(prev => prev.map(q => q.user.id === userId ? { ...q, role } : q));
  };

  const handleSendAllInvites = async () => {
    if (inviteQueue.length === 0) return;
    if (inviteQueue.some(q => q.role === 'OWNER') && !(await confirm({ title: 'Invite an Owner?', message: OWNER_WARNING, confirmLabel: 'Continue', tone: 'danger' }))) return;
    setSendingInvites(true);
    let sent = 0;
    for (const { user: u, role } of inviteQueue) {
      try {
        const res = await API.post(`/companies/${activeCompany.id}/invite`, {
          recipientIdentifier: u.username || u.email,
          role,
          message: '',
        });
        if (res.data.success) sent++;
      } catch (err) {
        toast.error(`${getDisplayName(u)}: ${err.response?.data?.message || 'the invitation was not sent. Try again.'}`);
      }
    }
    if (sent > 0) toast.success(`${sent} invitation${sent > 1 ? 's' : ''} sent`);
    setInviteQueue([]);
    setShowInvitePanel(false);
    fetchPendingInvites();
    setSendingInvites(false);
  };

  const handleRoleChange = async (memberId, newRole) => {
    if (newRole === 'OWNER' && !(await confirm({ title: 'Make this member an Owner?', message: OWNER_WARNING, confirmLabel: 'Make Owner', tone: 'danger' }))) return;
    try {
      const res = await API.put(`/companies/${activeCompany.id}/members/${memberId}`, { role: newRole });
      if (res.data.success) {
        toast.success(`Role changed to ${roleLabel(newRole)}`);
        setMembers(prev => prev.map(m => m.id === memberId ? { ...m, role: newRole } : m));
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not change the role. Try again.');
    }
  };

  const handleRemoveMember = async (memberId, name) => {
    if (!(await confirm({ title: `Remove ${name}?`, message: 'They lose access to this company. You can invite them again later.', confirmLabel: 'Remove', tone: 'danger' }))) return;
    setRemovingId(memberId);
    try {
      const res = await API.delete(`/companies/${activeCompany.id}/members/${memberId}`);
      if (res.data.success) {
        toast.success(res.data.message);
        setMembers(prev => prev.filter(m => m.id !== memberId));
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not remove them. Try again.');
    } finally {
      setRemovingId(null);
    }
  };

  // Map today's attendance state per user
  const attendanceMap = {};
  todayAttendance.forEach(a => {
    attendanceMap[a.user_id] = a;
  });

  // Client-side filtering for live member search & role filter
  const filteredMembers = members.filter(m => {
    const profile = m.profiles || {};
    const q = memberSearchQuery.trim().toLowerCase();

    const matchesSearch = !q || (
      profile.name?.toLowerCase().includes(q) ||
      profile.username?.toLowerCase().includes(q) ||
      profile.email?.toLowerCase().includes(q)
    );

    const matchesRole = roleFilter === 'ALL' || m.role === roleFilter;

    return matchesSearch && matchesRole;
  });

  const memberRow = (m) => {
    const profile = m.profiles || {};
    const name = getDisplayName(profile, 'Member');
    const locked = m.role === 'OWNER' || m.user_id === user?.id;
    const att = attendanceMap[m.user_id];
    const showsDay = canViewAllAttendance || m.user_id === user?.id;
    const editable = canManageMembers && !locked && (roles.includes('ADMIN') || m.role !== 'ADMIN');

    return (
      <li key={m.id || m.user_id} className="flex items-center gap-x-3 px-4 py-3 transition-colors hover:bg-surface-2/60 sm:gap-x-4 sm:px-5">
        <div className="flex min-w-0 flex-1 items-center gap-3">
          <Avatar name={profile.name || profile.username} src={profile.avatar_url} size="md" />
          <div className="min-w-0">
            <Link to={`/users/${getHandle(profile, '')}`} className="block truncate text-sm font-medium text-fg hover:underline">
              {name}{m.user_id === user?.id && <span className="font-normal text-fg-3"> (you)</span>}
            </Link>
            <p className="truncate text-xs text-fg-3">
              @{getHandle(profile, 'user')}
              {showsDay && att?.clock_in && !att?.clock_out && <span className="text-ok sm:hidden"> · In since {new Date(att.clock_in).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>}
              {m.joined_at && <span className="hidden sm:inline">{` · joined ${new Date(m.joined_at).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })}`}</span>}
            </p>
          </div>
        </div>

        <div className="hidden w-28 shrink-0 text-xs sm:block">
          {!showsDay ? null : att?.clock_in && !att?.clock_out ? (
            <span className="inline-flex items-center gap-1.5 text-fg-2">
              <span className="h-2 w-2 rounded-full bg-ok" aria-hidden="true" />
              In {new Date(att.clock_in).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
            </span>
          ) : att?.clock_out ? (
            <span className="text-fg-3">Left after {att.duration_minutes || 0}m</span>
          ) : att ? (
            <span className="inline-flex items-center gap-1.5 text-fg-2">
              <span className="h-2 w-2 rounded-full bg-ok" aria-hidden="true" /> Present
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 text-fg-3">
              <span className="h-2 w-2 rounded-full border border-line-strong" aria-hidden="true" /> Not marked
            </span>
          )}
        </div>

        <div className="ml-auto flex shrink-0 items-center gap-1 lg:hidden">
          <span className="text-xs text-fg-3">{roleLabel(m.role)}</span>
          {!locked && (editable || canManageMembers) ? (
            <button type="button" onClick={() => setManaging(m.id)} className="-mr-3 flex h-11 w-11 items-center justify-center text-fg-3 active:opacity-50" aria-label={`Manage ${name}`}>
              <MoreHorizontal className="h-5 w-5" />
            </button>
          ) : <span className="w-8" />}
        </div>

        <div className="ml-auto hidden w-40 shrink-0 items-center justify-end gap-1 lg:flex">
          {editable ? (
            <select aria-label={`Role of ${name}`} value={m.role} onChange={(e) => handleRoleChange(m.id, e.target.value)} className="w-[124px] cursor-pointer rounded-lg bg-surface-2 px-2.5 py-1.5 !text-sm text-fg-2">
              {roles.map((r) => <option key={r} value={r}>{roleLabel(r)}</option>)}
            </select>
          ) : (
            <span className="ws-badge ws-badge-gray">{roleLabel(m.role)}</span>
          )}
          {canManageMembers && (
            <span className="flex w-8 justify-end">
              {!locked && (
                <button
                  type="button"
                  onClick={() => handleRemoveMember(m.id, name)}
                  disabled={removingId === m.id}
                  className="rounded-lg p-1.5 text-fg-3 transition-colors hover:bg-bad-soft hover:text-bad disabled:opacity-50"
                  aria-label={`Remove ${name}`}
                  title="Remove from company"
                >
                  {removingId === m.id ? <Spinner className="w-4" /> : <Trash2 className="h-4 w-4" />}
                </button>
              )}
            </span>
          )}
        </div>
      </li>
    );
  };

  // Phones: role and removal live in a sheet, so a row stays readable.
  const managed = members.find((m) => m.id === managing);
  const managedEditable = managed && canManageMembers && (roles.includes('ADMIN') || managed.role !== 'ADMIN');

  if (loading) return <RouteSkeleton />;
  if (failed) return <LoadFailed onRetry={reload} />;

  const inToday = members.filter((m) => attendanceMap[m.user_id]).length;
  const openInvite = () => { setShowInvitePanel(true); setInviteQueue([]); setInviteSearch(''); setInviteSearchResults([]); };
  const roleCounts = Object.fromEntries(ROLES.map((r) => [r.id, members.filter((m) => m.role === r.id).length]));

  return (
    <div className="w-full space-y-6 px-4 py-4 sm:space-y-8 sm:px-6 sm:py-6 lg:px-8">
      <PageHeader
        title="Members"
        description={`${members.length} ${members.length === 1 ? 'person' : 'people'} in ${activeCompany?.name}.${canViewAllAttendance ? ` ${inToday} marked present today.` : ''}`}
        actions={canInviteMembers && (
          <button type="button" onClick={openInvite} className="ws-btn-primary">
            <UserPlus className="h-4 w-4" /> Invite people
          </button>
        )}
      />

      {canInviteMembers && <JoinRequests companyId={companyId} onJoined={() => reload({ quiet: true })} />}

      <Overview
        headline={canViewAllAttendance ? `${inToday} of ${members.length} in today` : `${members.length} ${members.length === 1 ? 'person' : 'people'} in ${activeCompany?.name}`}
        segments={canViewAllAttendance ? [
          { key: 'IN', label: 'Marked present', bar: 'bg-ok', value: inToday },
          { key: 'OUT', label: 'Not marked', bar: 'bg-fg-3', value: members.length - inToday },
        ] : []}
      />

      <div className="grid grid-cols-1 items-start gap-y-8 xl:gap-x-14 xl:grid-cols-[minmax(0,1fr)_300px]">
        <section className="ws-section overflow-hidden" aria-label="People">
          <div className="border-b border-line px-4 pb-4 sm:px-5">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-fg-3" />
              <input
                type="search"
                value={memberSearchQuery}
                onChange={(e) => setMemberSearchQuery(e.target.value)}
                placeholder="Search by name or username"
                aria-label="Search members"
                className="ws-input w-full !pl-9"
              />
            </div>
            <div className="-mx-4 mt-3 overflow-x-auto px-4 lg:hidden">
              <Segmented
                label="Role"
                value={roleFilter}
                onChange={setRoleFilter}
                options={[{ value: 'ALL', label: 'Everyone' }, ...ROLES.filter((r) => roleCounts[r.id]).map((r) => ({ value: r.id, label: `${roleLabel(r.id)} ${roleCounts[r.id]}` }))]}
              />
            </div>
          </div>
          {filteredMembers.length === 0 ? (
            <EmptyState scene="people" title="No one matches" description="Try another name, or choose All roles." />
          ) : (
            <ul className="ws-stagger divide-y divide-line">{filteredMembers.map(memberRow)}</ul>
          )}
        </section>

        <aside className="space-y-4">
          <section className="ws-section p-2 max-lg:hidden" aria-label="Filter by role">
            <h2 className="px-2 pb-1 pt-2 text-sm font-semibold text-fg">Roles</h2>
            {[{ id: 'ALL', can: null }, ...ROLES].map((r) => (
              <button
                key={r.id}
                type="button"
                aria-pressed={roleFilter === r.id}
                onClick={() => setRoleFilter(r.id)}
                className={`block w-full rounded-lg px-2 py-2 text-left transition-colors ${roleFilter === r.id ? 'bg-surface-2' : 'hover:bg-surface-2/60'}`}
              >
                <span className="flex items-center justify-between text-sm font-medium text-fg">
                  {r.id === 'ALL' ? 'All roles' : roleLabel(r.id)}
                  <span className="font-normal tabular-nums text-fg-3">{r.id === 'ALL' ? members.length : roleCounts[r.id]}</span>
                </span>
                {r.can && <span className="mt-0.5 block text-xs leading-relaxed text-fg-3">{r.can}</span>}
              </button>
            ))}
          </section>

          {canManageMembers && pendingInvites.length > 0 && (
            <section className="ws-section p-4" aria-label="Invitations waiting">
              <h2 className="text-sm font-semibold text-fg">Invited, not joined yet</h2>
              <ul className="mt-2 space-y-2">
                {pendingInvites.map((invite) => (
                  <li key={invite.id} className="flex items-center justify-between gap-2 text-sm">
                    <span className="truncate text-fg-2">@{invite.recipient_username || 'user'}</span>
                    <span className="shrink-0 text-xs text-fg-3">{roleLabel(invite.role || 'EMPLOYEE')}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </aside>
      </div>

      <Modal isOpen={Boolean(managed)} onClose={() => setManaging(null)} title={managed ? getDisplayName(managed.profiles || managed.profile, 'Member') : ''}>
        {managed && (
          <>
            {managedEditable && (
              <ul className="-mx-5 -mt-3 divide-y divide-line" aria-label="Role">
                {ROLES.filter((r) => roles.includes(r.id)).map((r) => (
                  <li key={r.id}>
                    <button
                      type="button"
                      aria-pressed={managed.role === r.id}
                      onClick={() => { setManaging(null); if (managed.role !== r.id) handleRoleChange(managed.id, r.id); }}
                      className="flex w-full items-center gap-3 px-5 py-3 text-left"
                    >
                      <span className="flex-1">
                        <span className="block text-sm font-medium text-fg">{roleLabel(r.id)}</span>
                        <span className="block text-xs text-fg-3">{r.can}</span>
                      </span>
                      {managed.role === r.id && <Check className="h-5 w-5 shrink-0 text-accent-text" aria-hidden="true" />}
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {canManageMembers && (
              <button
                type="button"
                onClick={() => { setManaging(null); handleRemoveMember(managed.id, getDisplayName(managed.profiles || managed.profile, 'Member')); }}
                className="ws-btn-secondary mt-4 w-full !text-bad"
              >
                <Trash2 className="h-4 w-4" /> Remove from company
              </button>
            )}
          </>
        )}
      </Modal>

      <Modal isOpen={showInvitePanel} onClose={() => setShowInvitePanel(false)} title="Invite people" variant="sheet">
        <div className="space-y-4">
          <JoinLink company={activeCompany} />

          <div className="border-t border-line pt-5">
            <h3 className="text-sm font-semibold text-fg">Invite someone who has an account</h3>
            <p className="mt-1 text-sm text-fg-2">Find them, choose their role, then send.</p>
          </div>

          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-fg-3" />
            <input
              type="search"
              value={inviteSearch}
              onChange={(e) => handleInviteSearch(e.target.value)}
              placeholder="Name, username or email"
              aria-label="Find a person"
              className="ws-input w-full !pl-9"
            />
          </div>

          {(inviteSearchResults.length > 0 || inviteSearching) && (
            <ul className="divide-y divide-line rounded-lg border border-line">
              {inviteSearching ? (
                <li className="px-3 py-2 text-xs text-fg-3">Searching…</li>
              ) : inviteSearchResults.map((u) => (
                <li key={u.id} className="flex items-center gap-3 px-3 py-2">
                  <Avatar name={u.name || u.username} src={u.avatar_url} size="sm" />
                  <button type="button" onClick={() => navigate(`/users/${u.username}`)} className="min-w-0 flex-1 text-left">
                    <span className="block truncate text-sm text-fg">{getDisplayName(u)}</span>
                    <span className="block truncate text-xs text-fg-3">@{getHandle(u)}</span>
                  </button>
                  {inviteQueue.some((q) => q.user.id === u.id) ? (
                    <span className="text-xs text-fg-3">Added</span>
                  ) : (
                    <button type="button" onClick={() => addToQueue(u)} className="ws-btn-secondary !px-2.5 !py-1 !text-xs">Add</button>
                  )}
                </li>
              ))}
            </ul>
          )}

          {inviteQueue.length > 0 && (
            <div>
              <h3 className="text-sm font-semibold text-fg">To invite ({inviteQueue.length})</h3>
              <ul className="mt-2 divide-y divide-line rounded-lg border border-line">
                {inviteQueue.map(({ user: u, role }) => (
                  <li key={u.id} className="flex items-center gap-3 px-3 py-2">
                    <Avatar name={u.name || u.username} src={u.avatar_url} size="sm" />
                    <span className="min-w-0 flex-1 truncate text-sm text-fg">{getDisplayName(u)}</span>
                    <select aria-label={`Role for ${getDisplayName(u)}`} value={role} onChange={(e) => updateQueueRole(u.id, e.target.value)} className="w-[124px] cursor-pointer rounded-lg bg-surface-2 px-2.5 py-1.5 !text-sm text-fg-2">
                      {roles.map((r) => <option key={r} value={r}>{roleLabel(r)}</option>)}
                    </select>
                    <button type="button" onClick={() => removeFromQueue(u.id)} className="rounded-lg p-1 text-fg-3 hover:bg-bad-soft hover:text-bad" aria-label={`Do not invite ${getDisplayName(u)}`}>
                      <X className="h-4 w-4" />
                    </button>
                  </li>
                ))}
              </ul>
              <button type="button" onClick={handleSendAllInvites} disabled={sendingInvites} className="ws-btn-primary mt-3 w-full">
                {sendingInvites ? <Spinner className="w-4" /> : <Send className="h-4 w-4" />}
                {sendingInvites ? 'Sending…' : `Send ${inviteQueue.length} ${inviteQueue.length > 1 ? 'invitations' : 'invitation'}`}
              </button>
            </div>
          )}
        </div>
      </Modal>
    </div>
  );
}
