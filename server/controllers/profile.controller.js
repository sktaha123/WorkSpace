const { supabaseAdmin, createUserClient } = require('../config/supabase');
const { isOpen } = require('../config/closing');
const { escapeLike, hasStar, isUuid } = require('../utils/input');
const { tell } = require('../utils/notify');
const { forgetUser } = require('../utils/signed-in');

// GET /api/users/search?q=
// Runs as the signed-in user: the SQL function reads auth.uid() from the token
// and takes no caller-supplied identity.
exports.searchUsersGlobal = async (req, res) => {
  try {
    const term = String(req.query.q || '').trim();

    if (term.length < 2) {
      return res.status(200).json({ success: true, users: [] });
    }

    const { data: users, error } = await createUserClient(req.accessToken)
      .rpc('search_users', { search_query: term });
    if (error) throw error;

    res.status(200).json({ success: true, users: users || [] });
  } catch (error) {
    console.error('Search Users Global Error:', error.message);
    res.status(500).json({ success: false, message: 'Could not search users. Try again.' });
  }
};

// GET /api/users/:username
exports.getUserProfile = async (req, res) => {
  try {
    const { username } = req.params;
    const cleanUsername = username?.trim() || '';

    if (!cleanUsername || hasStar(cleanUsername)) {
      return res.status(404).json({ success: false, message: 'User not found.' });
    }

    // Search case-insensitively, exact match
    const { data: profile, error } = await supabaseAdmin
      .from('profiles')
      .select('*')
      .ilike('username', escapeLike(cleanUsername))
      .limit(1)
      .maybeSingle();

    if (error) throw error;
    if (!profile || profile.closing_at) {
      return res.status(404).json({ success: false, message: 'User not found.' });
    }

    const isSelf = req.user.id === profile.id;

    const active = (userId, columns) => supabaseAdmin
      .from('company_members').select(columns).eq('user_id', userId).eq('status', 'ACTIVE');
    const [connection, mine, theirs] = await Promise.all([
      isSelf ? { data: null } : supabaseAdmin
        .from('profile_connections')
        .select('status')
        .eq('requester_id', req.user.id)
        .eq('recipient_id', profile.id)
        .maybeSingle(),
      active(req.user.id, 'company_id'),
      active(profile.id, 'role, companies(id, name, logo, industry, status)'),
    ]);
    const failed = connection.error || mine.error || theirs.error;
    if (failed) throw failed;

    const connectionStatus = connection.data?.status || 'NONE';
    const isFollower = ['FOLLOWING', 'ACCEPTED'].includes(connectionStatus);
    const myCompanies = new Set(mine.data.map((m) => m.company_id));
    const sharedCompanies = theirs.data
      .filter((m) => isOpen(m.companies) && myCompanies.has(m.companies.id))
      .map(({ role, companies: { status: _status, ...company } }) => ({ ...company, role }));

    // Apply privacy settings if profile is private and viewer is not self and not an accepted follower
    const privacy = profile.privacy_settings || {};
    const canViewFull = isSelf || profile.is_public || isFollower;

    const responseProfile = {
      id: profile.id,
      name: profile.name,
      username: profile.username,
      avatar_url: profile.avatar_url,
      is_public: profile.is_public !== false,
      followers_count: profile.followers_count || 0,
      following_count: profile.following_count || 0,
      connection_status: connectionStatus,
      isSelf,
      canViewFull,
      sharedCompanies: canViewFull && !privacy.hide_companies ? sharedCompanies : (isSelf ? sharedCompanies : []),
      bio: canViewFull && !privacy.hide_bio ? profile.bio : null,
      skills: canViewFull && !privacy.hide_skills ? profile.skills : null,
      // Anyone with an account can open a public profile, so a phone number is only for people of the same company.
      phone: isSelf || (sharedCompanies.length > 0 && !privacy.hide_phone) ? profile.phone : null,
      social_links: canViewFull ? profile.social_links : null,
      created_at: profile.created_at,
    };

    res.status(200).json({ success: true, profile: responseProfile });
  } catch (error) {
    console.error('Get User Profile Error:', error.message);
    res.status(500).json({ success: false, message: 'Could not load user profile. Try again.' });
  }
};

// POST /api/users/:targetId/follow
exports.followUser = async (req, res) => {
  try {
    const { targetId } = req.params;
    const requesterId = req.user.id;

    if (requesterId === targetId) {
      return res.status(400).json({ success: false, message: 'You cannot follow yourself.' });
    }

    if (!isUuid(targetId)) return res.status(404).json({ success: false, message: 'Target user not found.' });

    const [{ data: targetProfile, error: targetError }, { data: existing, error: existingError }] = await Promise.all([
      supabaseAdmin.from('profiles').select('id, is_public, name').eq('id', targetId).is('closing_at', null).maybeSingle(),
      supabaseAdmin.from('profile_connections').select('*').eq('requester_id', requesterId).eq('recipient_id', targetId).maybeSingle(),
    ]);
    if (targetError || existingError) throw targetError || existingError;

    if (!targetProfile) {
      return res.status(404).json({ success: false, message: 'Target user not found.' });
    }

    const isPublic = targetProfile.is_public !== false;
    const status = isPublic ? 'FOLLOWING' : 'PENDING';

    // Asking again changes nothing and tells nobody twice, unless a private profile has become public since.
    if (existing && (existing.status !== 'PENDING' || !isPublic)) {
      return res.status(200).json({ success: true, message: existing.status === 'PENDING' ? 'Your request is waiting for an answer.' : `You follow ${targetProfile.name}.`, status: existing.status, connection: existing });
    }

    const { data: connection, error } = await supabaseAdmin
      .from('profile_connections')
      .upsert({
        requester_id: requesterId,
        recipient_id: targetId,
        status,
        updated_at: new Date().toISOString(),
      }, { onConflict: 'requester_id,recipient_id' })
      .select()
      .single();

    if (error) throw error;

    const who = req.user.name || req.user.username;
    await tell(req.io, [targetId], {
      title: isPublic ? 'New follower' : 'Follow request',
      message: isPublic ? `${who} follows you.` : `${who} asks to follow you.`,
      type: isPublic ? 'NEW_FOLLOWER' : 'FOLLOW_REQUEST',
      link: isPublic ? `/users/${req.user.username}` : '/profile',
    }, { related_entity_id: requesterId, entity_type: 'USER', actor_id: requesterId });

    res.status(200).json({
      success: true,
      message: isPublic ? `Now following ${targetProfile.name}.` : `Follow request sent to ${targetProfile.name}.`,
      status,
      connection,
    });
  } catch (error) {
    console.error('Follow User Error:', error.message);
    res.status(500).json({ success: false, message: 'Could not follow user. Try again.' });
  }
};

// DELETE /api/users/:targetId/unfollow
exports.unfollowUser = async (req, res) => {
  try {
    const { targetId } = req.params;
    const requesterId = req.user.id;
    if (!isUuid(targetId)) return res.status(404).json({ success: false, message: 'Target user not found.' });

    const { error } = await supabaseAdmin
      .from('profile_connections')
      .delete()
      .eq('requester_id', requesterId)
      .eq('recipient_id', targetId);

    if (error) throw error;

    res.status(200).json({ success: true, message: 'You no longer follow them' });
  } catch (error) {
    console.error('Unfollow User Error:', error.message);
    res.status(500).json({ success: false, message: 'Could not unfollow user. Try again.' });
  }
};

// POST /api/users/connections/:connectionId/respond
exports.respondToFollowRequest = async (req, res) => {
  try {
    const { connectionId } = req.params;
    const { action } = req.body;
    if (!['ACCEPT', 'REJECT'].includes(action)) return res.status(400).json({ success: false, message: 'Accept or reject the request.' });
    if (!isUuid(connectionId)) return res.status(404).json({ success: false, message: 'Follow request not found.' });

    const { data: connection, error } = await supabaseAdmin
      .from('profile_connections')
      .select('*')
      .eq('id', connectionId)
      .eq('recipient_id', req.user.id)
      .eq('status', 'PENDING')
      .maybeSingle();
    if (error) throw error;

    if (!connection) {
      return res.status(404).json({ success: false, message: 'Follow request not found.' });
    }

    if (action === 'REJECT') {
      const { error: deleteError } = await supabaseAdmin
        .from('profile_connections')
        .delete()
        .eq('id', connectionId);
      if (deleteError) throw deleteError;

      return res.status(200).json({ success: true, message: 'Follow request rejected.' });
    }

    // ACCEPT
    const { data: updated, error: updateErr } = await supabaseAdmin
      .from('profile_connections')
      .update({ status: 'ACCEPTED', updated_at: new Date().toISOString() })
      .eq('id', connectionId)
      .select()
      .single();

    if (updateErr) throw updateErr;

    await tell(req.io, [connection.requester_id], {
      title: 'Follow request accepted',
      message: `${req.user.name || 'User'} accepted your follow request.`,
      type: 'NEW_FOLLOWER',
      link: `/users/${req.user.username}`,
    }, { actor_id: req.user.id });

    res.status(200).json({ success: true, message: 'Follow request accepted.', connection: updated });
  } catch (error) {
    console.error('Respond Follow Request Error:', error.message);
    res.status(500).json({ success: false, message: 'Could not save your answer. Try again.' });
  }
};

// GET /api/users/me/connections
exports.getMyConnections = async (req, res) => {
  try {
    const [{ data: following, error: e1 }, { data: followers, error: e2 }, { data: pendingRequests, error: e3 }] = await Promise.all([
      supabaseAdmin
        .from('profile_connections')
        .select('recipient_id, status')
        .eq('requester_id', req.user.id)
        .in('status', ['FOLLOWING', 'ACCEPTED']),
      supabaseAdmin
        .from('profile_connections')
        .select('requester_id, status')
        .eq('recipient_id', req.user.id)
        .in('status', ['FOLLOWING', 'ACCEPTED']),
      supabaseAdmin
        .from('profile_connections')
        .select('id, requester_id, created_at')
        .eq('recipient_id', req.user.id)
        .eq('status', 'PENDING'),
    ]);
    if (e1 || e2 || e3) throw e1 || e2 || e3;

    // Fetch profiles for following, followers, and pending
    const allProfileIds = Array.from(new Set([
      ...(following?.map(f => f.recipient_id) || []),
      ...(followers?.map(f => f.requester_id) || []),
      ...(pendingRequests?.map(p => p.requester_id) || []),
    ]));

    let profilesMap = {};
    if (allProfileIds.length > 0) {
      const { data: profiles } = await supabaseAdmin
        .from('profiles')
        .select('id, name, username, avatar_url, bio')
        .in('id', allProfileIds);
      profiles?.forEach(p => { profilesMap[p.id] = p; });
    }

    res.status(200).json({
      success: true,
      following: following?.map(f => ({ ...(profilesMap[f.recipient_id] || {}), status: f.status })) || [],
      followers: followers?.map(f => ({ ...(profilesMap[f.requester_id] || {}), status: f.status })) || [],
      pendingRequests: pendingRequests?.map(p => ({ connectionId: p.id, ...(profilesMap[p.requester_id] || {}), requestedAt: p.created_at })) || [],
    });
  } catch (error) {
    console.error('Get Connections Error:', error.message);
    res.status(500).json({ success: false, message: 'Could not load connections. Try again.' });
  }
};

// PUT /api/auth/privacy
exports.updatePrivacySettings = async (req, res) => {
  try {
    const { is_public, privacy_settings } = req.body;

    const updates = {};
    if (typeof is_public === 'boolean') updates.is_public = is_public;
    if (privacy_settings && typeof privacy_settings === 'object') updates.privacy_settings = privacy_settings;

    const { data: profile, error } = await supabaseAdmin
      .from('profiles')
      .update(updates)
      .eq('id', req.user.id)
      .select()
      .single();

    if (error) throw error;
    forgetUser(req.user.id);

    res.status(200).json({ success: true, message: 'Privacy settings updated.', profile });
  } catch (error) {
    console.error('Update Privacy Error:', error.message);
    res.status(500).json({ success: false, message: 'Could not update privacy settings. Try again.' });
  }
};
