const { supabaseAdmin } = require('../config/supabase');
const { announce } = require('../utils/live');
const crypto = require('crypto');
const {
  COMPANY_ROLES, isOwnerOrAdmin, canAssign, canManage, roleChangeError, actorRole,
} = require('../utils/roles');
const {
  isUuid, escapeLike, hasStar, toSearchTerm, safeFileName,
} = require('../utils/input');
const { departmentInCompany, redactCompany, redactMemberships } = require('../utils/access');
const { COMPANY_TYPES, normalizeEnum, upper } = require('../utils/enums');
const { setupColumns } = require('../config/levels');
const { evictFromCompany } = require('../src/socket');

const generateCode = (prefix = 'WS') =>
  `${prefix}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;

// Invitation columns that are safe to return to company managers (never the token).
const INVITE_FIELDS = 'id, company_id, sender_id, recipient_user_id, recipient_username, role, department_id, status, expires_at, created_at, message';

// POST /api/companies
exports.createCompany = async (req, res) => {
  try {
    const { name, description, website, industry, companyType, email, phone, address, city, state, country, postalCode, employeeCount, socialLinks } = req.body;
    const userId = req.user.id;

    if (!name?.trim()) {
      return res.status(400).json({ success: false, message: 'Company name is required.' });
    }
    const type = companyType ? normalizeEnum(companyType, COMPANY_TYPES, upper) : 'OFFICE';
    if (!type) {
      return res.status(400).json({ success: false, message: `Company type must be one of: ${COMPANY_TYPES.join(', ')}.` });
    }

    const setup = setupColumns(req.body); // what the sign-up questions chose
    if (setup.error) return res.status(400).json({ success: false, message: setup.error });

    let logoUrl = null;
    if (req.file) {
      if (req.file.size > 500 * 1024) {
        return res.status(400).json({ success: false, message: 'Logo file size exceeds 500 KB limit.' });
      }

      const fileName = `logos/${userId}_${Date.now()}_${safeFileName(req.file.originalname)}`;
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
        company_type: type,
        ...setup.columns,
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

    // Its chats: one where everyone writes, and one for news
    await supabaseAdmin.from('chats').insert([
      { company_id: company.id, type: 'COMPANY', name: 'General Company Chat' },
      { company_id: company.id, type: 'ANNOUNCEMENT', name: 'Announcements' },
    ]);

    res.status(201).json({ success: true, message: 'Company created!', company });
  } catch (error) {
    console.error('Create Company Error:', error.message);
    res.status(500).json({ success: false, message: error.message || 'Failed to create company.' });
  }
};

// PATCH /api/companies/:companyId/setup  { level, workplace, extraFeatures }: how much of the app the company sees.
exports.updateSetup = async (req, res) => {
  try {
    const { error: invalid, columns } = setupColumns(req.body);
    if (invalid) return res.status(400).json({ success: false, message: invalid });
    if (!Object.keys(columns).length) return res.status(400).json({ success: false, message: 'Nothing to change.' });
    const { data: company, error } = await supabaseAdmin
      .from('companies')
      .update({ ...columns, updated_at: new Date().toISOString() })
      .eq('id', req.company.id)
      .select('id, level, workplace, extra_features')
      .single();
    if (error) throw error;
    res.status(200).json({ success: true, company });
  } catch (error) {
    console.error('Update Company Setup Error:', error.message);
    res.status(500).json({ success: false, message: 'Could not save this. Try again.' });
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
    if (!isOwnerOrAdmin(req)) {
      return res.status(403).json({ success: false, message: 'Permission denied. Only company admins can update profile.' });
    }

    const updates = { updated_at: new Date().toISOString() };

    const newType = companyType ? normalizeEnum(companyType, COMPANY_TYPES, upper) : undefined;
    if (companyType && !newType) {
      return res.status(400).json({ success: false, message: `Company type must be one of: ${COMPANY_TYPES.join(', ')}.` });
    }

    if (name) updates.name = name;
    if (description !== undefined) updates.description = description;
    if (website !== undefined) updates.website = website;
    if (industry !== undefined) updates.industry = industry;
    if (newType) updates.company_type = newType;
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

      const fileName = `logos/${req.company.id}_${Date.now()}_${safeFileName(req.file.originalname)}`;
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
    res.status(200).json({ success: true, memberships: redactMemberships(memberships) });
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
        ...redactCompany(company, actorRole(req)),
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

    if (!isUuid(memberId)) {
      return res.status(404).json({ success: false, message: 'Member not found.' });
    }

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

    if (!isSelf && !isOwnerOrAdmin(req)) {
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

// GET /api/companies/:companyId/search-users?query=   (Owner / Admin)
exports.searchUsersToInvite = async (req, res) => {
  try {
    const cleanQuery = toSearchTerm(req.query.query);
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

// POST /api/companies/:companyId/invite   (Owner / Admin)
exports.inviteUser = async (req, res) => {
  const fail = (code, message) => res.status(code).json({ success: false, message });
  try {
    const { recipientIdentifier, role = 'EMPLOYEE', departmentId } = req.body;
    const identifier = String(recipientIdentifier || '').trim();
    const message = String(req.body.message || '').trim().slice(0, 500) || null;

    if (!identifier) return fail(400, 'Please provide a username or email.');
    if (!COMPANY_ROLES.includes(role)) return fail(400, 'Invalid role.');
    if (!canAssign(req, role)) return fail(403, 'You cannot invite someone with that role.');
    if (departmentId && !(await departmentInCompany(req.company.id, departmentId))) {
      return fail(400, 'Department not found.');
    }

    // Exact match only. Display names are never used to pick a recipient.
    let query = supabaseAdmin.from('profiles').select('id, name, username');
    if (identifier.includes('@')) {
      const { data: userId, error } = await supabaseAdmin.rpc('find_user_id_by_email', { p_email: identifier });
      if (error) throw error;
      query = userId ? query.eq('id', userId) : null;
    } else if (hasStar(identifier)) {
      query = null;
    } else {
      query = query.ilike('username', escapeLike(identifier));
    }
    const { data: matches, error: matchError } = query ? await query.limit(2) : { data: [] };
    if (matchError) throw matchError;
    if (matches.length !== 1) return fail(404, 'No registered user found with that username or email.');
    const target = matches[0];

    const { data: member } = await supabaseAdmin
      .from('company_members')
      .select('id')
      .eq('company_id', req.company.id)
      .eq('user_id', target.id)
      .eq('status', 'ACTIVE')
      .maybeSingle();
    if (member) return fail(409, 'This user is already a member of this workspace.');

    // Let an expired invite be replaced.
    await supabaseAdmin
      .from('invitations')
      .update({ status: 'EXPIRED' })
      .eq('company_id', req.company.id)
      .eq('recipient_user_id', target.id)
      .eq('status', 'PENDING')
      .lte('expires_at', new Date().toISOString());

    const { data: pending } = await supabaseAdmin
      .from('invitations')
      .select('id')
      .eq('company_id', req.company.id)
      .eq('recipient_user_id', target.id)
      .eq('status', 'PENDING')
      .limit(1);
    if (pending?.length) return fail(409, 'An invite has already been sent to this user.');

    const token = crypto.randomBytes(32).toString('hex');
    const { data: invitation, error: insertError } = await supabaseAdmin
      .from('invitations')
      .insert({
        company_id: req.company.id,
        sender_id: req.user.id,
        recipient_user_id: target.id,
        recipient_username: target.username,
        role,
        department_id: departmentId || null,
        token,
        status: 'PENDING',
        expires_at: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
        message,
      })
      .select(INVITE_FIELDS)
      .single();
    if (insertError) throw insertError;

    const sender = req.user.name || req.user.username || 'Someone';
    const { data: notification } = await supabaseAdmin
      .from('notifications')
      .insert({
        user_id: target.id,
        company_id: req.company.id,
        title: `Workspace Invite: ${req.company.name}`,
        message: `${sender} invited you to join ${req.company.name} as ${role}.${message ? ` Message: "${message}"` : ''}`,
        type: 'COMPANY_INVITATION',
        link: `/invites?token=${token}`, // only the recipient can read or use it
        is_read: false,
        related_entity_id: invitation.id,
        entity_type: 'INVITATION',
        meta: { invitationId: invitation.id, role },
      })
      .select()
      .single();
    req.io?.to(`user_${target.id}`).emit('notification', notification);

    return res.status(201).json({
      success: true,
      message: `Invite sent to ${target.name || target.username}!`,
      invitation,
    });
  } catch (error) {
    console.error('Invite Error:', error.message);
    return fail(500, 'Failed to send invite.');
  }
};

const ACCEPT_ERRORS = {
  INVALID: [404, 'Invitation invalid or already used.'],
  NOT_RECIPIENT: [403, 'This invitation is not for you.'],
  EXPIRED: [410, 'This invitation has expired.'],
  COMPANY_UNAVAILABLE: [403, 'This workspace is not available.'],
  SENDER_NOT_AUTHORIZED: [403, 'This invitation is no longer authorized. Ask for a new one.'],
};

// POST /api/companies/invitations/respond
exports.respondToInvitation = async (req, res) => {
  const fail = (code, message) => res.status(code).json({ success: false, message });
  try {
    const token = String(req.body.token || '');
    const { action } = req.body;
    if (!token || !['ACCEPT', 'DECLINE', 'REJECT'].includes(action)) return fail(400, 'Invalid request.');

    const { data: invitation } = await supabaseAdmin
      .from('invitations')
      .select('id, sender_id, company_id, recipient_user_id, companies(name)')
      .eq('token', token)
      .eq('status', 'PENDING')
      .maybeSingle();
    if (!invitation) return fail(...ACCEPT_ERRORS.INVALID);
    if (invitation.recipient_user_id !== req.user.id) return fail(...ACCEPT_ERRORS.NOT_RECIPIENT);

    const accepting = action === 'ACCEPT';
    if (accepting) {
      // Atomic, and re-checks expiry, recipient and the sender's authority.
      const { data: result, error } = await supabaseAdmin.rpc('accept_invitation', {
        p_token: token,
        p_user_id: req.user.id,
      });
      if (error) throw error;
      if (!['ACCEPTED', 'ALREADY_MEMBER'].includes(result)) {
        return fail(...(ACCEPT_ERRORS[result] || ACCEPT_ERRORS.INVALID));
      }
    } else {
      const { error } = await supabaseAdmin
        .from('invitations')
        .update({ status: 'DECLINED' })
        .eq('id', invitation.id)
        .eq('status', 'PENDING');
      if (error) throw error;
    }

    const name = req.user.name || req.user.username || 'A user';
    await supabaseAdmin.from('notifications').insert({
      user_id: invitation.sender_id,
      company_id: invitation.company_id,
      title: accepting ? 'Invite Accepted' : 'Invite Declined',
      message: `${name} ${accepting ? 'accepted your invitation and joined' : 'declined your invitation to join'} ${invitation.companies?.name}.`,
      type: accepting ? 'INVITATION_ACCEPTED' : 'INVITATION_REJECTED',
      link: '/members',
      is_read: false,
    });

    if (accepting) announce(req.io, invitation.company_id, 'company');
    return res.status(200).json({
      success: true,
      message: accepting ? 'Successfully joined the company!' : 'Invitation declined.',
    });
  } catch (error) {
    console.error('Respond Invitation Error:', error.message);
    return fail(500, 'Error processing invitation.');
  }
};

// PUT /api/companies/:companyId/members/:memberId   (Owner / Admin)
exports.updateMemberRole = async (req, res) => {
  const fail = (code, message) => res.status(code).json({ success: false, message });
  try {
    const { memberId } = req.params;
    const { role, status, departmentId } = req.body;
    if (!isUuid(memberId)) return fail(404, 'Member not found.');

    const { data: current } = await supabaseAdmin
      .from('company_members')
      .select('*')
      .eq('id', memberId)
      .eq('company_id', req.company.id)
      .maybeSingle();
    if (!current) return fail(404, 'Member not found.');

    const updates = {};

    if (role && role !== current.role) {
      const problem = roleChangeError(req, current, role);
      if (problem) return fail(403, problem);
      updates.role = role;
    }

    if (status && status !== current.status) {
      if (!['ACTIVE', 'INACTIVE'].includes(status)) return fail(400, 'Invalid status.');
      if (!canManage(req, current) || current.user_id === req.user.id) {
        return fail(403, 'You cannot change this member.');
      }
      updates.status = status;
    }

    if (departmentId !== undefined) {
      if (departmentId && !(await departmentInCompany(req.company.id, departmentId))) {
        return fail(400, 'Department not found.');
      }
      updates.department_id = departmentId || null;
    }

    if (!Object.keys(updates).length) {
      return res.status(200).json({ success: true, message: 'No changes.', member: current });
    }

    const { data: member, error } = await supabaseAdmin
      .from('company_members')
      .update(updates)
      .eq('id', current.id)
      .select()
      .single();
    if (error) throw error;

    if (updates.status === 'INACTIVE') {
      await evictFromCompany(req.io, member.user_id, req.company.id);
    }

    if (updates.role) {
      await supabaseAdmin.from('notifications').insert({
        user_id: member.user_id,
        company_id: req.company.id,
        title: 'Role Changed',
        message: `Your role in ${req.company.name} was changed to ${updates.role}.`,
        type: 'ROLE_CHANGED',
        link: '/members',
        is_read: false,
      });
    }

    return res.status(200).json({ success: true, message: 'Member updated.', member });
  } catch (error) {
    console.error('Update Member Error:', error.message);
    return fail(500, 'Failed to update member.');
  }
};

// DELETE /api/companies/:companyId/members/:memberId   (Owner / Admin)
exports.removeMember = async (req, res) => {
  try {
    const { memberId } = req.params;
    if (!isUuid(memberId)) {
      return res.status(404).json({ success: false, message: 'Member not found.' });
    }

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

    if (!canManage(req, memberToRemove)) {
      return res.status(403).json({ success: false, message: 'You cannot remove this member.' });
    }

    const { error: removeError } = await supabaseAdmin
      .from('company_members')
      .update({ status: 'INACTIVE' })
      .eq('id', memberToRemove.id)
      .eq('company_id', req.company.id);

    if (removeError) throw removeError;

    await evictFromCompany(req.io, memberToRemove.user_id, req.company.id);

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

// GET /api/companies/:companyId/invitations   (Owner / Admin / Manager, read only)
exports.getPendingInvitations = async (req, res) => {
  try {
    const { data: invitations, error } = await supabaseAdmin
      .from('invitations')
      .select(INVITE_FIELDS)
      .eq('company_id', req.company.id)
      .eq('status', 'PENDING')
      .gt('expires_at', new Date().toISOString())
      .order('created_at', { ascending: false });

    if (error) throw error;

    const senderIds = [...new Set(invitations.map((i) => i.sender_id))];
    const { data: senders } = senderIds.length
      ? await supabaseAdmin.from('profiles').select('id, name, username, avatar_url').in('id', senderIds)
      : { data: [] };
    const byId = Object.fromEntries((senders || []).map((p) => [p.id, p]));

    res.status(200).json({
      success: true,
      invitations: invitations.map((i) => ({ ...i, profiles: byId[i.sender_id] || null })),
    });
  } catch (error) {
    console.error('Get Invitations Error:', error.message);
    res.status(500).json({ success: false, message: 'Failed to fetch invitations.' });
  }
};

// GET /api/companies/my-invites
exports.getMyInvitations = async (req, res) => {
  try {
    const { data, error } = await supabaseAdmin
      .from('invitations')
      .select('*, companies(name, id, unique_id)')
      .eq('recipient_user_id', req.user.id)
      .eq('status', 'PENDING')
      .gt('expires_at', new Date().toISOString())
      .order('created_at', { ascending: false });

    if (error) throw error;

    res.status(200).json({ success: true, invitations: data || [] });
  } catch (error) {
    console.error('Get My Invitations Error:', error.message);
    res.status(500).json({ success: false, invitations: [], message: 'Failed to fetch your invitations.' });
  }
};

// GET /api/companies/public/:companyId  — public company profile (authenticated users)
exports.getPublicCompany = async (req, res) => {
  try {
    const { companyId } = req.params;

    if (!isUuid(companyId)) {
      return res.status(404).json({ success: false, message: 'Company not found.' });
    }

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
    const cleanQuery = toSearchTerm(req.query.q);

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
