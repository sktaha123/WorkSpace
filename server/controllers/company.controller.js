const { supabaseAdmin } = require('../config/supabase');
const crypto = require('crypto');

const generateCode = (prefix = 'WS') =>
  `${prefix}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;

// POST /api/companies
exports.createCompany = async (req, res) => {
  try {
    const { name, description, website, industry } = req.body;
    const userId = req.user.id;

    let logoUrl = null;
    if (req.file) {
      const fileName = `logos/${userId}_${Date.now()}_${req.file.originalname}`;
      const { data, error } = await supabaseAdmin.storage
        .from('worksphere-files')
        .upload(fileName, req.file.buffer, { contentType: req.file.mimetype, upsert: true });

      if (!error) {
        const { data: pub } = supabaseAdmin.storage.from('worksphere-files').getPublicUrl(fileName);
        logoUrl = pub.publicUrl;
      }
    }

    const { data: company, error } = await supabaseAdmin
      .from('companies')
      .insert({
        name,
        description,
        website,
        industry,
        logo: logoUrl,
        unique_id: generateCode('COMP'),
        invite_code: generateCode('INV'),
        owner_id: userId,
        status: 'ACTIVE',
      })
      .select()
      .single();

    if (error) throw error;

    // Add owner as OWNER member
    await supabaseAdmin.from('company_members').insert({
      company_id: company.id,
      user_id: userId,
      role: 'OWNER',
      status: 'ACTIVE',
    });

    // Create default general chat
    await supabaseAdmin.from('chats').insert({
      company_id: company.id,
      type: 'COMPANY',
      name: 'General Company Chat',
    });

    res.status(201).json({ success: true, message: 'Company created!', company });
  } catch (error) {
    console.error('Create Company Error:', error.message);
    res.status(500).json({ success: false, message: error.message || 'Failed to create company.' });
  }
};

// GET /api/companies/my-companies
exports.getUserCompanies = async (req, res) => {
  try {
    const { data: memberships, error } = await supabaseAdmin
      .from('company_members')
      .select('*, companies(*)')
      .eq('user_id', req.user.id)
      .eq('status', 'ACTIVE');

    if (error) throw error;
    res.status(200).json({ success: true, memberships });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to fetch companies.' });
  }
};

// GET /api/companies/:companyId
exports.getCompanyDetails = async (req, res) => {
  try {
    const { data: company, error } = await supabaseAdmin
      .from('companies')
      .select('*, departments(*)')
      .eq('id', req.company.id)
      .single();

    if (error) throw error;

    // Fetch members
    const { data: members } = await supabaseAdmin
      .from('company_members')
      .select('*')
      .eq('company_id', req.company.id)
      .eq('status', 'ACTIVE');

    // Fetch profiles for members
    const userIds = members?.map(m => m.user_id) || [];
    let profilesMap = {};
    if (userIds.length > 0) {
      const { data: profiles } = await supabaseAdmin
        .from('profiles')
        .select('id, name, username, avatar_url, skills')
        .in('id', userIds);

      profiles?.forEach(p => {
        profilesMap[p.id] = p;
      });
    }

    const companyMembers = members?.map(m => ({
      ...m,
      profiles: profilesMap[m.user_id] || { id: m.user_id, name: 'User', username: 'user' }
    })) || [];

    res.status(200).json({
      success: true,
      company: {
        ...company,
        company_members: companyMembers
      },
      membersCount: companyMembers.length,
      currentRole: req.membership.role,
    });
  } catch (error) {
    console.error('Get Company Details Error:', error.message);
    res.status(500).json({ success: false, message: 'Error fetching company details.' });
  }
};

// GET /api/companies/:companyId/search-users?query=
exports.searchUsersToInvite = async (req, res) => {
  try {
    const { query } = req.query;
    const cleanQuery = query?.trim();
    if (!cleanQuery) {
      return res.status(200).json({ success: true, users: [] });
    }

    // Get existing active member user_ids
    const { data: existingMembers } = await supabaseAdmin
      .from('company_members')
      .select('user_id')
      .eq('company_id', req.company.id)
      .eq('status', 'ACTIVE');

    const existingIds = new Set(existingMembers?.map(m => m.user_id) || []);

    // Search profiles table matching name or username (case-insensitive substring match)
    const { data: users, error } = await supabaseAdmin
      .from('profiles')
      .select('id, name, username, avatar_url, skills')
      .or(`username.ilike.%${cleanQuery}%,name.ilike.%${cleanQuery}%`)
      .limit(20);

    if (error) throw error;

    // Filter out users who are already active members
    const filteredUsers = (users || []).filter(u => !existingIds.has(u.id));

    res.status(200).json({ success: true, users: filteredUsers });
  } catch (error) {
    console.error('Search Users Error:', error.message);
    res.status(500).json({ success: false, message: 'Error searching users.', users: [] });
  }
};

// POST /api/companies/:companyId/invite
// Sends an in-app invite notification. User must accept or decline.
exports.inviteUser = async (req, res) => {
  try {
    const { recipientIdentifier, role = 'EMPLOYEE', departmentId, message } = req.body;
    const cleanIdentifier = recipientIdentifier?.trim();

    if (!cleanIdentifier) {
      return res.status(400).json({ success: false, message: 'Please provide a username or email.' });
    }

    // 1. Find target user in public.profiles
    let targetUser = null;

    const { data: profiles } = await supabaseAdmin
      .from('profiles')
      .select('id, name, username, avatar_url')
      .or(`username.ilike.${cleanIdentifier},name.ilike.${cleanIdentifier}`);

    if (profiles && profiles.length > 0) {
      targetUser = profiles[0];
    } else {
      // Look up by email via admin auth
      const { data: usersData } = await supabaseAdmin.auth.admin.listUsers();
      const matchedUser = usersData?.users?.find(
        u => u.email?.toLowerCase() === cleanIdentifier.toLowerCase()
      );
      if (matchedUser) {
        targetUser = { id: matchedUser.id, name: matchedUser.email, username: matchedUser.email?.split('@')[0] };
      }
    }

    if (!targetUser) {
      return res.status(404).json({
        success: false,
        message: 'No user found with that username or email. They must be registered first.',
      });
    }

    // 2. Check if already a member
    const { data: existingMember } = await supabaseAdmin
      .from('company_members')
      .select('id')
      .eq('company_id', req.company.id)
      .eq('user_id', targetUser.id)
      .eq('status', 'ACTIVE')
      .maybeSingle();

    if (existingMember) {
      return res.status(409).json({ success: false, message: 'This user is already a member of this workspace.' });
    }

    // 3. Check for pending invite
    const { data: existingInvite } = await supabaseAdmin
      .from('invitations')
      .select('id')
      .eq('company_id', req.company.id)
      .eq('recipient_user_id', targetUser.id)
      .eq('status', 'PENDING')
      .maybeSingle();

    if (existingInvite) {
      return res.status(409).json({ success: false, message: 'An invite has already been sent to this user.' });
    }

    // 4. Create the invitation record
    const token = crypto.randomBytes(20).toString('hex');
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();

    const invitePayload = {
      company_id: req.company.id,
      sender_id: req.user.id,
      recipient_user_id: targetUser.id,
      recipient_email: null,
      recipient_username: targetUser.username,
      role,
      department_id: departmentId || null,
      token,
      status: 'PENDING',
      expires_at: expiresAt,
    };
    if (message) invitePayload.message = message;

    let invitation = null;
    let inviteError = null;

    const { data: invData, error: err1 } = await supabaseAdmin
      .from('invitations')
      .insert(invitePayload)
      .select()
      .single();

    if (err1 && (err1.message?.includes('message') || err1.message?.includes('recipient_user_id'))) {
      // Fallback for missing optional columns if migration was not run yet
      delete invitePayload.message;
      delete invitePayload.recipient_user_id;
      const { data: fallbackInv, error: err2 } = await supabaseAdmin
        .from('invitations')
        .insert(invitePayload)
        .select()
        .single();
      invitation = fallbackInv;
      inviteError = err2;
    } else {
      invitation = invData;
      inviteError = err1;
    }

    if (inviteError) throw inviteError;

    // 5. Get sender's profile for notification text
    const { data: senderProfile } = await supabaseAdmin
      .from('profiles')
      .select('name, username')
      .eq('id', req.user.id)
      .single();

    const senderName = senderProfile?.name || senderProfile?.username || 'Someone';

    // 6. Send in-app notification to recipient
    await supabaseAdmin.from('notifications').insert({
      user_id: targetUser.id,
      company_id: req.company.id,
      title: `Workspace Invite: ${req.company.name}`,
      message: message
        ? `${senderName} invited you to join ${req.company.name} as ${role}. Message: "${message}"`
        : `${senderName} invited you to join ${req.company.name} as ${role}.`,
      type: 'INVITE',
      link: `/invites?token=${token}`,
      is_read: false,
      meta: JSON.stringify({ token, invitationId: invitation.id, role }),
    });

    return res.status(201).json({
      success: true,
      message: `Invite sent to ${targetUser.name || cleanIdentifier}! They will receive a notification to accept.`,
      invitation,
    });
  } catch (error) {
    console.error('Invite Error:', error.message);
    res.status(500).json({ success: false, message: error.message || 'Failed to send invite.' });
  }
};

// POST /api/companies/invitations/respond
exports.respondToInvitation = async (req, res) => {
  try {
    const { token, action } = req.body;

    const { data: invitation, error } = await supabaseAdmin
      .from('invitations')
      .select('*, companies(name)')
      .eq('token', token)
      .eq('status', 'PENDING')
      .single();

    if (error || !invitation) {
      return res.status(404).json({ success: false, message: 'Invitation invalid or expired.' });
    }

    // Verify this is the correct recipient
    if (invitation.recipient_user_id && invitation.recipient_user_id !== req.user.id) {
      return res.status(403).json({ success: false, message: 'This invitation is not for you.' });
    }

    if (action === 'DECLINE') {
      await supabaseAdmin.from('invitations').update({ status: 'DECLINED' }).eq('id', invitation.id);

      // Notify sender of decline
      await supabaseAdmin.from('notifications').insert({
        user_id: invitation.sender_id,
        company_id: invitation.company_id,
        title: 'Invite Declined',
        message: `${req.user.name || 'A user'} declined your invitation to join ${invitation.companies?.name}.`,
        type: 'INVITE_RESPONSE',
        link: '/members',
        is_read: false,
      });

      return res.status(200).json({ success: true, message: 'Invitation declined.' });
    }

    // Accept
    await supabaseAdmin.from('invitations').update({ status: 'ACCEPTED' }).eq('id', invitation.id);

    const { error: memberError } = await supabaseAdmin
      .from('company_members')
      .upsert({
        company_id: invitation.company_id,
        user_id: req.user.id,
        role: invitation.role || 'EMPLOYEE',
        department_id: invitation.department_id,
        status: 'ACTIVE',
      }, { onConflict: 'company_id,user_id' });

    if (memberError) throw memberError;

    // Notify sender of acceptance
    await supabaseAdmin.from('notifications').insert({
      user_id: invitation.sender_id,
      company_id: invitation.company_id,
      title: 'Invite Accepted! 🎉',
      message: `${req.user.name || 'A user'} accepted your invitation and joined ${invitation.companies?.name}.`,
      type: 'INVITE_RESPONSE',
      link: '/members',
      is_read: false,
    });

    res.status(200).json({ success: true, message: 'Successfully joined the company!' });
  } catch (error) {
    console.error('Respond Invitation Error:', error.message);
    res.status(500).json({ success: false, message: 'Error processing invitation.' });
  }
};

// PUT /api/companies/:companyId/members/:memberId
exports.updateMemberRole = async (req, res) => {
  try {
    const { memberId } = req.params;
    const { role, status, departmentId } = req.body;

    const updates = {};
    if (role) updates.role = role;
    if (status) updates.status = status;
    if (departmentId !== undefined) updates.department_id = departmentId;

    const { data: member, error } = await supabaseAdmin
      .from('company_members')
      .update(updates)
      .eq('id', memberId)
      .eq('company_id', req.company.id)
      .select()
      .single();

    if (error) throw error;

    res.status(200).json({ success: true, message: 'Member updated.', member });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to update member.' });
  }
};

// DELETE /api/companies/:companyId/members/:memberId
exports.removeMember = async (req, res) => {
  try {
    const { memberId } = req.params;

    // Get the member first (matching by company_members table primary key ID OR user_id)
    const { data: members, error: fetchError } = await supabaseAdmin
      .from('company_members')
      .select('*')
      .eq('company_id', req.company.id)
      .or(`id.eq.${memberId},user_id.eq.${memberId}`);

    const memberToRemove = members && members.length > 0 ? members[0] : null;

    if (fetchError || !memberToRemove) {
      return res.status(404).json({ success: false, message: 'Member not found.' });
    }

    // Cannot remove the OWNER
    if (memberToRemove.role === 'OWNER') {
      return res.status(403).json({ success: false, message: 'Cannot remove the workspace owner.' });
    }

    // Cannot remove yourself (use logout for that)
    if (memberToRemove.user_id === req.user.id) {
      return res.status(400).json({ success: false, message: 'You cannot remove yourself. Use Leave Workspace instead.' });
    }

    // Soft-delete by setting status to INACTIVE
    const { error: removeError } = await supabaseAdmin
      .from('company_members')
      .update({ status: 'INACTIVE' })
      .eq('id', memberToRemove.id)
      .eq('company_id', req.company.id);

    if (removeError) throw removeError;

    // Fetch profile safely for display name
    const { data: userProfile } = await supabaseAdmin
      .from('profiles')
      .select('name')
      .eq('id', memberToRemove.user_id)
      .single();

    // Notify the removed user
    await supabaseAdmin.from('notifications').insert({
      user_id: memberToRemove.user_id,
      company_id: req.company.id,
      title: 'Removed from Workspace',
      message: `You have been removed from ${req.company.name}.`,
      type: 'COMPANY_REMOVED',
      link: '/dashboard',
      is_read: false,
    });

    res.status(200).json({
      success: true,
      message: `${userProfile?.name || 'Member'} has been removed from the workspace.`,
    });
  } catch (error) {
    console.error('Remove Member Error:', error.message);
    res.status(500).json({ success: false, message: 'Failed to remove member.' });
  }
};

// GET /api/companies/:companyId/invitations
exports.getPendingInvitations = async (req, res) => {
  try {
    const { data: invitations, error } = await supabaseAdmin
      .from('invitations')
      .select('*, profiles!invitations_sender_id_fkey(name, username, avatar_url)')
      .eq('company_id', req.company.id)
      .eq('status', 'PENDING')
      .order('created_at', { ascending: false });

    if (error) throw error;

    res.status(200).json({ success: true, invitations: invitations || [] });
  } catch (error) {
    console.error('Get Invitations Error:', error.message);
    res.status(500).json({ success: false, message: 'Failed to fetch invitations.' });
  }
};

// GET /api/companies/my-invites - Get invitations for the current user
// Looks up by recipient_user_id if column exists, falls back to username lookup
exports.getMyInvitations = async (req, res) => {
  try {
    // Get the user's username/email to search by
    const { data: profile } = await supabaseAdmin
      .from('profiles')
      .select('username')
      .eq('id', req.user.id)
      .single();

    // Try to fetch by recipient_user_id first, fall back to username
    let invitations = [];

    try {
      const { data, error } = await supabaseAdmin
        .from('invitations')
        .select('*, companies(name, id, unique_id)')
        .eq('recipient_user_id', req.user.id)
        .eq('status', 'PENDING')
        .order('created_at', { ascending: false });

      if (!error) {
        invitations = data || [];
      }
    } catch {
      // recipient_user_id column may not exist yet — use username fallback
    }

    // Also find invites targeted at this username
    if (profile?.username) {
      const { data: usernameInvites } = await supabaseAdmin
        .from('invitations')
        .select('*, companies(name, id, unique_id)')
        .eq('recipient_username', profile.username)
        .eq('status', 'PENDING')
        .order('created_at', { ascending: false });

      if (usernameInvites) {
        // Merge and de-duplicate
        const existingIds = new Set(invitations.map(i => i.id));
        for (const inv of usernameInvites) {
          if (!existingIds.has(inv.id)) invitations.push(inv);
        }
      }
    }

    res.status(200).json({ success: true, invitations });
  } catch (error) {
    console.error('Get My Invitations Error:', error.message);
    res.status(500).json({ success: false, invitations: [], message: 'Failed to fetch your invitations.' });
  }
};
