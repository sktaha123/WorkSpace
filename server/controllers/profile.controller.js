const { supabaseAdmin } = require('../config/supabase');

// GET /api/users/search?q=
exports.searchUsersGlobal = async (req, res) => {
  try {
    const { q } = req.query;
    const cleanQuery = q?.trim() || '';

    if (!cleanQuery) {
      return res.status(200).json({ success: true, users: [] });
    }

    // Call RPC function search_users_global or query directly with privacy rules
    const { data: users, error } = await supabaseAdmin.rpc('search_users_global', {
      search_query: cleanQuery,
      requesting_user_id: req.user.id,
    });

    if (error) {
      // Fallback if RPC fails or not created yet
      const { data: profiles, error: profileErr } = await supabaseAdmin
        .from('profiles')
        .select('id, name, username, bio, avatar_url, is_public, followers_count, following_count')
        .neq('id', req.user.id)
        .or(`username.ilike.%${cleanQuery}%,name.ilike.%${cleanQuery}%`)
        .limit(20);

      if (profileErr) throw profileErr;

      // Get follow statuses for current user
      const targetIds = profiles.map(p => p.id);
      let statusMap = {};
      if (targetIds.length > 0) {
        const { data: connections } = await supabaseAdmin
          .from('profile_connections')
          .select('recipient_id, status')
          .eq('requester_id', req.user.id)
          .in('recipient_id', targetIds);

        connections?.forEach(c => {
          statusMap[c.recipient_id] = c.status;
        });
      }

      const formatted = profiles.map(p => ({
        ...p,
        bio: p.is_public ? p.bio : null,
        connection_status: statusMap[p.id] || 'NONE',
      }));

      return res.status(200).json({ success: true, users: formatted });
    }

    res.status(200).json({ success: true, users: users || [] });
  } catch (error) {
    console.error('Search Users Global Error:', error.message);
    res.status(500).json({ success: false, message: 'Failed to search users.' });
  }
};

// GET /api/users/:username
exports.getUserProfile = async (req, res) => {
  try {
    const { username } = req.params;
    const cleanUsername = username?.trim() || '';

    // Search case-insensitively
    const { data: profile, error } = await supabaseAdmin
      .from('profiles')
      .select('*')
      .ilike('username', cleanUsername)
      .limit(1)
      .maybeSingle();

    if (error || !profile) {
      return res.status(404).json({ success: false, message: 'User not found.' });
    }

    const isSelf = req.user.id === profile.id;

    // Check connection/follow status
    let connectionStatus = 'NONE';
    let isFollower = false;

    if (!isSelf) {
      const { data: connection } = await supabaseAdmin
        .from('profile_connections')
        .select('status')
        .eq('requester_id', req.user.id)
        .eq('recipient_id', profile.id)
        .maybeSingle();

      if (connection) {
        connectionStatus = connection.status;
        isFollower = connection.status === 'FOLLOWING' || connection.status === 'ACCEPTED';
      }
    }

    // Check shared company memberships
    const { data: myCompanies } = await supabaseAdmin
      .from('company_members')
      .select('company_id')
      .eq('user_id', req.user.id)
      .eq('status', 'ACTIVE');

    const myCompanyIds = myCompanies?.map(c => c.company_id) || [];

    let sharedCompanies = [];
    if (myCompanyIds.length > 0) {
      const { data: targetCompanies } = await supabaseAdmin
        .from('company_members')
        .select('company_id, role')
        .eq('user_id', profile.id)
        .eq('status', 'ACTIVE')
        .in('company_id', myCompanyIds);

      const targetCompanyIds = targetCompanies?.map(tc => tc.company_id) || [];
      if (targetCompanyIds.length > 0) {
        const { data: comps } = await supabaseAdmin
          .from('companies')
          .select('id, name, logo, industry')
          .in('id', targetCompanyIds);

        const compMap = {};
        comps?.forEach(c => { compMap[c.id] = c; });

        sharedCompanies = targetCompanies.map(tc => ({
          ...(compMap[tc.company_id] || { id: tc.company_id, name: 'Workspace' }),
          role: tc.role,
        }));
      }
    }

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
      phone: canViewFull && !privacy.hide_phone ? profile.phone : null,
      social_links: canViewFull ? profile.social_links : null,
      created_at: profile.created_at,
    };

    res.status(200).json({ success: true, profile: responseProfile });
  } catch (error) {
    console.error('Get User Profile Error:', error.message);
    res.status(500).json({ success: false, message: 'Failed to fetch user profile.' });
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

    // Fetch target profile to check if public
    const { data: targetProfile, error: targetError } = await supabaseAdmin
      .from('profiles')
      .select('id, is_public, name')
      .eq('id', targetId)
      .single();

    if (targetError || !targetProfile) {
      return res.status(404).json({ success: false, message: 'Target user not found.' });
    }

    const isPublic = targetProfile.is_public !== false;
    const status = isPublic ? 'FOLLOWING' : 'PENDING';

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

    // Send notification to target
    await supabaseAdmin.from('notifications').insert({
      user_id: targetId,
      title: isPublic ? 'New follower' : 'Follow request received',
      message: isPublic
        ? `${req.user.name || req.user.username} started following you.`
        : `${req.user.name || req.user.username} requested to follow you.`,
      type: isPublic ? 'ROLE_CHANGED' : 'INVITE',
      link: isPublic ? `/users/${req.user.username}` : '/profile',
      is_read: false,
      related_entity_id: requesterId,
      entity_type: 'USER',
    });

    res.status(200).json({
      success: true,
      message: isPublic ? `Now following ${targetProfile.name}!` : `Follow request sent to ${targetProfile.name}.`,
      status,
      connection,
    });
  } catch (error) {
    console.error('Follow User Error:', error.message);
    res.status(500).json({ success: false, message: 'Failed to follow user.' });
  }
};

// DELETE /api/users/:targetId/unfollow
exports.unfollowUser = async (req, res) => {
  try {
    const { targetId } = req.params;
    const requesterId = req.user.id;

    const { error } = await supabaseAdmin
      .from('profile_connections')
      .delete()
      .eq('requester_id', requesterId)
      .eq('recipient_id', targetId);

    if (error) throw error;

    res.status(200).json({ success: true, message: 'Unfollowed successfully.' });
  } catch (error) {
    console.error('Unfollow User Error:', error.message);
    res.status(500).json({ success: false, message: 'Failed to unfollow user.' });
  }
};

// POST /api/users/connections/:connectionId/respond
exports.respondToFollowRequest = async (req, res) => {
  try {
    const { connectionId } = req.params;
    const { action } = req.body; // ACCEPT or REJECT

    const { data: connection, error } = await supabaseAdmin
      .from('profile_connections')
      .select('*')
      .eq('id', connectionId)
      .eq('recipient_id', req.user.id)
      .single();

    if (error || !connection) {
      return res.status(404).json({ success: false, message: 'Follow request not found.' });
    }

    if (action === 'REJECT') {
      await supabaseAdmin
        .from('profile_connections')
        .delete()
        .eq('id', connectionId);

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

    // Notify requester
    await supabaseAdmin.from('notifications').insert({
      user_id: connection.requester_id,
      title: 'Follow request accepted',
      message: `${req.user.name || 'User'} accepted your follow request.`,
      type: 'ROLE_CHANGED',
      link: `/users/${req.user.username}`,
      is_read: false,
    });

    res.status(200).json({ success: true, message: 'Follow request accepted!', connection: updated });
  } catch (error) {
    console.error('Respond Follow Request Error:', error.message);
    res.status(500).json({ success: false, message: 'Error processing follow request.' });
  }
};

// GET /api/users/me/connections
exports.getMyConnections = async (req, res) => {
  try {
    const { data: following } = await supabaseAdmin
      .from('profile_connections')
      .select('recipient_id, status')
      .eq('requester_id', req.user.id)
      .in('status', ['FOLLOWING', 'ACCEPTED']);

    const { data: followers } = await supabaseAdmin
      .from('profile_connections')
      .select('requester_id, status')
      .eq('recipient_id', req.user.id)
      .in('status', ['FOLLOWING', 'ACCEPTED']);

    const { data: pendingRequests } = await supabaseAdmin
      .from('profile_connections')
      .select('id, requester_id, created_at')
      .eq('recipient_id', req.user.id)
      .eq('status', 'PENDING');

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
    res.status(500).json({ success: false, message: 'Failed to fetch connections.' });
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

    res.status(200).json({ success: true, message: 'Privacy settings updated.', profile });
  } catch (error) {
    console.error('Update Privacy Error:', error.message);
    res.status(500).json({ success: false, message: 'Failed to update privacy settings.' });
  }
};
