const { supabaseAdmin } = require('../config/supabase');
const crypto = require('crypto');

const generateCode = (prefix = 'WS') =>
  `${prefix}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;

// POST /api/companies
exports.createCompany = async (req, res) => {
  try {
    const { name, description, website, industry, companyType, email, phone, address, city, state, country, postalCode, employeeCount, socialLinks } = req.body;
    const userId = req.user.id;

    if (!name?.trim()) {
      return res.status(400).json({ success: false, message: 'Company name is required.' });
    }

    let logoUrl = null;
    if (req.file) {
      if (req.file.size > 500 * 1024) {
        return res.status(400).json({ success: false, message: 'Logo file size exceeds 500 KB limit.' });
      }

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
        company_type: companyType || 'OFFICE',
        email,
        phone,
        address,
        city,
        state,
        country,
        postal_code: postalCode,
        employee_count: employeeCount ? parseInt(employeeCount) : 0,
        social_links: typeof socialLinks === 'string' ? JSON.parse(socialLinks) : (socialLinks || {}),
        unique_id: generateCode('COMP'),
        invite_code: generateCode('INV'),
        owner_id: userId,
        status: 'ACTIVE',
        verification_status: 'UNVERIFIED',
        is_verified: false,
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

// PUT /api/companies/:companyId/profile
exports.updateCompanyProfile = async (req, res) => {
  try {
    const {
      name,
      description,
      website,
      industry,
      companyType,
      email,
      phone,
      address,
      city,
      state,
      country,
      postalCode,
      employeeCount,
      socialLinks,
    } = req.body;

    // Check RBAC permission (OWNER or ADMIN)
    if (!['OWNER', 'ADMIN'].includes(req.membership.role) && req.user.system_role !== 'SUPER_ADMIN') {
      return res.status(403).json({ success: false, message: 'Permission denied. Only company admins can update profile.' });
    }

    const updates = { updated_at: new Date().toISOString() };

    if (name) updates.name = name;
    if (description !== undefined) updates.description = description;
    if (website !== undefined) updates.website = website;
    if (industry !== undefined) updates.industry = industry;
    if (companyType) updates.company_type = companyType;
    if (email !== undefined) updates.email = email;
    if (phone !== undefined) updates.phone = phone;
    if (address !== undefined) updates.address = address;
    if (city !== undefined) updates.city = city;
    if (state !== undefined) updates.state = state;
    if (country !== undefined) updates.country = country;
    if (postalCode !== undefined) updates.postal_code = postalCode;
    if (employeeCount !== undefined) updates.employee_count = parseInt(employeeCount) || 0;

    if (socialLinks) {
      updates.social_links = typeof socialLinks === 'string' ? JSON.parse(socialLinks) : socialLinks;
    }

    // Logo update if uploaded
    if (req.file) {
      if (req.file.size > 500 * 1024) {
        return res.status(400).json({ success: false, message: 'Logo file size exceeds 500 KB limit.' });
      }

      const fileName = `logos/${req.company.id}_${Date.now()}_${req.file.originalname}`;
      const { error: uploadError } = await supabaseAdmin.storage
        .from('worksphere-files')
        .upload(fileName, req.file.buffer, { contentType: req.file.mimetype, upsert: true });

      if (uploadError) throw uploadError;

      const { data: pub } = supabaseAdmin.storage.from('worksphere-files').getPublicUrl(fileName);
      updates.logo = pub.publicUrl;
    }

    const { data: company, error } = await supabaseAdmin
      .from('companies')
      .update(updates)
      .eq('id', req.company.id)
      .select()
      .single();

    if (error) throw error;

    res.status(200).json({ success: true, message: 'Company profile updated successfully!', company });
  } catch (error) {
    console.error('Update Company Profile Error:', error.message);
    res.status(500).json({ success: false, message: error.message || 'Failed to update company profile.' });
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
    const { data: company, error: companyError } = await supabaseAdmin
      .from('companies')
      .select('*, departments(*)')
      .eq('id', req.company.id)
      .single();

    if (companyError) throw companyError;

    const { data: members, error: membersError } = await supabaseAdmin
      .from('company_members')
      .select('*')
      .eq('company_id', req.company.id)
      .eq('status', 'ACTIVE');

    if (membersError) throw membersError;

    const userIds = members?.map(m => m.user_id) || [];
    const profilesMap = {};

    if (userIds.length > 0) {
      const { data: profiles, error: profilesError } = await supabaseAdmin
        .from('profiles')
        .select('id, name, username, avatar_url, skills')
        .in('id', userIds);

      if (profilesError) {
        console.error('Failed to fetch company member profiles:', profilesError);
        throw profilesError;
      }

      (profiles || []).forEach(profile => {
        profilesMap[profile.id] = profile;
      });
    }

    const companyMembers = (members || []).map(member => ({
      ...member,
      profiles: profilesMap[member.user_id] || {
        id: member.user_id,
        name: 'User',
        username: 'user',
      },
    }));

    res.status(200).json({
      success: true,
      company: {
        ...company,
        company_members: companyMembers,
      },
      membersCount: companyMembers.length,
      currentRole: req.membership.role,
    });
  } catch (error) {
    console.error('Get Company Details Error:', error.message || error);
    res.status(500).json({ success: false, message: 'Error fetching company details.' });
  }
};

// PATCH /api/companies/:companyId/members/:memberId/directory-visibility
exports.toggleDirectoryVisibility = async (req, res) => {
  try {
    const { memberId } = req.params;
    const { directoryVisible } = req.body;

    // Users can toggle their own visibility, or owners/admins can toggle
    const { data: member } = await supabaseAdmin
      .from('company_members')
      .select('*')
      .eq('id', memberId)
      .eq('company_id', req.company.id)
      .single();

    if (!member) {
      return res.status(404).json({ success: false, message: 'Member not found.' });
    }

    const isSelf = member.user_id === req.user.id;
    const isAdmin = ['OWNER', 'ADMIN'].includes(req.membership.role);

    if (!isSelf && !isAdmin) {
      return res.status(403).json({ success: false, message: 'Permission denied.' });
    }

    const { data: updated, error } = await supabaseAdmin
      .from('company_members')
      .update({ directory_visible: Boolean(directoryVisible) })
      .eq('id', member.id)
      .select()
      .single();

    if (error) throw error;

    res.status(200).json({ success: true, message: 'Directory visibility updated.', member: updated });
  } catch (error) {
    console.error('Toggle Directory Visibility Error:', error.message);
    res.status(500).json({ success: false, message: 'Failed to update visibility.' });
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

    const { data: users, error } = await supabaseAdmin
      .from('profiles')
      .select('id, name, username, avatar_url, skills')
      .or(`username.ilike.%${cleanQuery}%,name.ilike.%${cleanQuery}%`)
      .limit(20);

    if (error) throw error;

    const filteredUsers = (users || []).filter(u => !existingIds.has(u.id));

    res.status(200).json({ success: true, users: filteredUsers });
  } catch (error) {
    console.error('Search Users Error:', error.message);
    res.status(500).json({ success: false, message: 'Error searching users.', users: [] });
  }
};

// POST /api/companies/:companyId/invite
exports.inviteUser = async (req, res) => {
  try {
    const { recipientIdentifier, role = 'EMPLOYEE', departmentId, message } = req.body;
    const cleanIdentifier = recipientIdentifier?.trim();

    if (!cleanIdentifier) {
      return res.status(400).json({ success: false, message: 'Please provide a username or email.' });
    }

    let targetUser = null;

    const { data: profiles } = await supabaseAdmin
      .from('profiles')
      .select('id, name, username, avatar_url')
      .or(`username.ilike.${cleanIdentifier},name.ilike.${cleanIdentifier}`);

    if (profiles && profiles.length > 0) {
      targetUser = profiles[0];
    } else {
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
      message: message || null,
    };

    const { data: invitation, error: inviteError } = await supabaseAdmin
      .from('invitations')
      .insert(invitePayload)
      .select()
      .single();

    if (inviteError) throw inviteError;

    const { data: senderProfile } = await supabaseAdmin
      .from('profiles')
      .select('name, username')
      .eq('id', req.user.id)
      .single();

    const senderName = senderProfile?.name || senderProfile?.username || 'Someone';

    await supabaseAdmin.from('notifications').insert({
      user_id: targetUser.id,
      company_id: req.company.id,
      title: `Workspace Invite: ${req.company.name}`,
      message: message
        ? `${senderName} invited you to join ${req.company.name} as ${role}. Message: "${message}"`
        : `${senderName} invited you to join ${req.company.name} as ${role}.`,
      type: 'COMPANY_INVITATION',
      link: `/invites?token=${token}`,
      is_read: false,
      related_entity_id: invitation.id,
      entity_type: 'INVITATION',
      meta: JSON.stringify({ token, invitationId: invitation.id, role }),
    });

    return res.status(201).json({
      success: true,
      message: `Invite sent to ${targetUser.name || cleanIdentifier}!`,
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
      .maybeSingle();

    if (error || !invitation) {
      return res.status(404).json({ success: false, message: 'Invitation invalid or expired.' });
    }

    if (invitation.recipient_user_id && invitation.recipient_user_id !== req.user.id) {
      return res.status(403).json({ success: false, message: 'This invitation is not for you.' });
    }

    const { data: actingProfile } = await supabaseAdmin
      .from('profiles')
      .select('name, username')
      .eq('id', req.user.id)
      .maybeSingle();

    const actingName = actingProfile?.name || actingProfile?.username || req.user.email?.split('@')[0] || 'A user';

    if (action === 'DECLINE' || action === 'REJECT') {
      await supabaseAdmin.from('invitations').update({ status: 'DECLINED' }).eq('id', invitation.id);

      await supabaseAdmin.from('notifications').insert({
        user_id: invitation.sender_id,
        company_id: invitation.company_id,
        title: 'Invite Declined',
        message: `${actingName} declined your invitation to join ${invitation.companies?.name}.`,
        type: 'INVITATION_REJECTED',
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

    await supabaseAdmin.from('notifications').insert({
      user_id: invitation.sender_id,
      company_id: invitation.company_id,
      title: 'Invite Accepted',
      message: `${actingName} accepted your invitation and joined ${invitation.companies?.name}.`,
      type: 'INVITATION_ACCEPTED',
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

    if (role) {
      await supabaseAdmin.from('notifications').insert({
        user_id: member.user_id,
        company_id: req.company.id,
        title: 'Role Changed 🔄',
        message: `Your role in ${req.company.name} was changed to ${role}.`,
        type: 'ROLE_CHANGED',
        link: '/members',
        is_read: false,
      });
    }

    res.status(200).json({ success: true, message: 'Member updated.', member });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to update member.' });
  }
};

// DELETE /api/companies/:companyId/members/:memberId
exports.removeMember = async (req, res) => {
  try {
    const { memberId } = req.params;

    const { data: members, error: fetchError } = await supabaseAdmin
      .from('company_members')
      .select('*')
      .eq('company_id', req.company.id)
      .or(`id.eq.${memberId},user_id.eq.${memberId}`);

    const memberToRemove = members && members.length > 0 ? members[0] : null;

    if (fetchError || !memberToRemove) {
      return res.status(404).json({ success: false, message: 'Member not found.' });
    }

    if (memberToRemove.role === 'OWNER') {
      return res.status(403).json({ success: false, message: 'Cannot remove the workspace owner.' });
    }

    if (memberToRemove.user_id === req.user.id) {
      return res.status(400).json({ success: false, message: 'You cannot remove yourself.' });
    }

    const { error: removeError } = await supabaseAdmin
      .from('company_members')
      .update({ status: 'INACTIVE' })
      .eq('id', memberToRemove.id)
      .eq('company_id', req.company.id);

    if (removeError) throw removeError;

    await supabaseAdmin.from('notifications').insert({
      user_id: memberToRemove.user_id,
      company_id: req.company.id,
      title: 'Removed from Workspace',
      message: `You have been removed from ${req.company.name}.`,
      type: 'EMPLOYEE_REMOVED',
      link: '/dashboard',
      is_read: false,
    });

    res.status(200).json({
      success: true,
      message: 'Member has been removed from the workspace.',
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

// GET /api/companies/my-invites
exports.getMyInvitations = async (req, res) => {
  try {
    const { data: profile } = await supabaseAdmin
      .from('profiles')
      .select('username')
      .eq('id', req.user.id)
      .single();

    let invitations = [];

    const { data, error } = await supabaseAdmin
      .from('invitations')
      .select('*, companies(name, id, unique_id)')
      .eq('recipient_user_id', req.user.id)
      .eq('status', 'PENDING')
      .order('created_at', { ascending: false });

    if (!error && data) {
      invitations = data;
    }

    if (profile?.username) {
      const { data: usernameInvites } = await supabaseAdmin
        .from('invitations')
        .select('*, companies(name, id, unique_id)')
        .eq('recipient_username', profile.username)
        .eq('status', 'PENDING')
        .order('created_at', { ascending: false });

      if (usernameInvites) {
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

// GET /api/companies/public/:companyId  — public company profile (authenticated users)
exports.getPublicCompany = async (req, res) => {
  try {
    const { companyId } = req.params;

    const { data: company, error } = await supabaseAdmin
      .from('companies')
      .select('id, name, description, logo, industry, company_type, website, city, state, country, employee_count, social_links, verification_status, is_verified, created_at, unique_id')
      .eq('id', companyId)
      .single();

    if (error || !company) {
      return res.status(404).json({ success: false, message: 'Company not found.' });
    }

    // Count active members (public stat)
    const { count: memberCount } = await supabaseAdmin
      .from('company_members')
      .select('id', { count: 'exact', head: true })
      .eq('company_id', companyId)
      .eq('status', 'ACTIVE');

    // Check if current user is a member
    const { data: myMembership } = await supabaseAdmin
      .from('company_members')
      .select('role')
      .eq('company_id', companyId)
      .eq('user_id', req.user.id)
      .eq('status', 'ACTIVE')
      .maybeSingle();

    res.status(200).json({
      success: true,
      company: {
        ...company,
        member_count: memberCount || 0,
        viewer_membership: myMembership || null,
      },
    });
  } catch (error) {
    console.error('Get Public Company Error:', error.message);
    res.status(500).json({ success: false, message: 'Failed to fetch company profile.' });
  }
};

// GET /api/companies/search?q=  — global company search for Navbar
exports.searchCompaniesGlobal = async (req, res) => {
  try {
    const { q } = req.query;
    const cleanQuery = q?.trim() || '';

    if (!cleanQuery) {
      return res.status(200).json({ success: true, companies: [] });
    }

    const { data: companies, error } = await supabaseAdmin
      .from('companies')
      .select('id, name, logo, industry, is_verified, verification_status, city, country')
      .or(`name.ilike.%${cleanQuery}%,industry.ilike.%${cleanQuery}%`)
      .eq('status', 'ACTIVE')
      .limit(10);

    if (error) throw error;

    res.status(200).json({ success: true, companies: companies || [] });
  } catch (error) {
    console.error('Search Companies Global Error:', error.message);
    res.status(500).json({ success: false, message: 'Failed to search companies.' });
  }
};
