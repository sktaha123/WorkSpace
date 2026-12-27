const { supabaseAdmin } = require('../config/supabase');
const { isOpen } = require('../config/closing');
const { announce } = require('../utils/live');
const { tell } = require('../utils/notify');
const { endPay, markPay } = require('../utils/pay');
const crypto = require('crypto');
const {
  COMPANY_ROLES, can, canAssign, canManage, roleChangeError, actorRole,
} = require('../utils/roles');
const {
  isUuid, escapeLike, hasStar, toSearchTerm, safeFileName, words,
} = require('../utils/input');
const { departmentInCompany, redactCompany, redactMemberships } = require('../utils/access');
const { COMPANY_TYPES, normalizeEnum, upper } = require('../utils/enums');
const { changed } = require('../config/permissions');
const { setupColumns } = require('../config/levels');
const { CURRENCIES, readStages, readFields } = require('../config/work');
const { evictFromCompany } = require('../src/socket');

const generateCode = (prefix = 'WS') =>
  `${prefix}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;

// Invitation columns that are safe to return to company managers (never the token).
const INVITE_FIELDS = 'id, company_id, sender_id, recipient_user_id, recipient_username, role, department_id, status, expires_at, created_at, message';

const MAX_LOGO = 500 * 1024;
const SOCIALS = ['linkedin', 'twitter', 'facebook', 'instagram', 'youtube', 'website'];

/** The links a company shows, as sent by a form (text) or as an object. Null when it is neither. */
const readSocials = (value) => {
  let links = value;
  if (typeof value === 'string') {
    try { links = JSON.parse(value); } catch { return null; }
  }
  if (!links || typeof links !== 'object' || Array.isArray(links)) return null;
  return Object.fromEntries(SOCIALS.map((key) => [key, words(links[key], 300) || '']));
};

// Text columns a company's owner fills in: [field in the request, column, most letters].
const COMPANY_TEXT = [
  ['description', 'description', 2000], ['website', 'website', 300], ['industry', 'industry', 100], ['email', 'email', 200],
  ['phone', 'phone', 40], ['address', 'address', 300], ['city', 'city', 100], ['state', 'state', 100], ['country', 'country', 100],
  ['postalCode', 'postal_code', 20],
];
/** Only what was sent. */
const companyText = (body) => Object.fromEntries(COMPANY_TEXT
  .filter(([field]) => body[field] !== undefined).map(([field, column, most]) => [column, words(body[field], most)]));
const headcount = (value) => Math.min(Math.max(parseInt(value, 10) || 0, 0), 1000000);

const storeLogo = async (file, ownerId) => {
  const path = `logos/${ownerId}_${Date.now()}_${safeFileName(file.originalname)}`;
  const { error } = await supabaseAdmin.storage
    .from('worksphere-files')
    .upload(path, file.buffer, { contentType: file.mimetype, upsert: true });
  if (error) throw error;
  return supabaseAdmin.storage.from('worksphere-files').getPublicUrl(path).data.publicUrl;
};

// POST /api/companies
exports.createCompany = async (req, res) => {
  try {
    const { companyType, employeeCount, socialLinks } = req.body;
    const name = words(req.body.name, 120);
    const userId = req.user.id;

    if (!name) {
      return res.status(400).json({ success: false, message: 'Company name is required.' });
    }
    const type = companyType ? normalizeEnum(companyType, COMPANY_TYPES, upper) : 'OFFICE';
    if (!type) {
      return res.status(400).json({ success: false, message: `Company type must be one of: ${COMPANY_TYPES.join(', ')}.` });
    }

    const setup = setupColumns(req.body); // what the sign-up questions chose
    if (setup.error) return res.status(400).json({ success: false, message: setup.error });

    const links = socialLinks ? readSocials(socialLinks) : {};
    if (!links) return res.status(400).json({ success: false, message: 'The links could not be read.' });
    if (req.file?.size > MAX_LOGO) return res.status(400).json({ success: false, message: 'Logo file size exceeds 500 KB limit.' });

    // A logo that cannot be stored does not stop a company from starting. It can be added later.
    const logoUrl = req.file
      ? await storeLogo(req.file, userId).catch((e) => { console.error('Company Logo Error:', e.message); return null; })
      : null;
    const { data: company, error } = await supabaseAdmin
      .from('companies')
      .insert({
        ...companyText(req.body),
        name,
        logo: logoUrl,
        company_type: type,
        ...setup.columns,
        employee_count: headcount(employeeCount),
        social_links: links,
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

    // Its chats: one where everyone writes, and one for news. Then its owner. A company without them cannot be used, so
    // if either fails it is taken back, and the person can try again.
    try {
      const { error: chatError } = await supabaseAdmin.from('chats').insert([
        { company_id: company.id, type: 'COMPANY', name: 'General Company Chat' },
        { company_id: company.id, type: 'ANNOUNCEMENT', name: 'Announcements' },
      ]);
      if (chatError) throw chatError;
      const { error: ownerError } = await supabaseAdmin.from('company_members').insert({
        company_id: company.id,
        user_id: userId,
        role: 'OWNER',
        status: 'ACTIVE',
      });
      if (ownerError) throw ownerError;
    } catch (unfinished) {
      const { error: undoError } = await supabaseAdmin.from('companies').delete().eq('id', company.id);
      if (undoError) console.error('Create Company, not taken back:', company.id, undoError.message);
      throw unfinished;
    }

    res.status(201).json({ success: true, message: 'Company created.', company });
  } catch (error) {
    console.error('Create Company Error:', error.message);
    res.status(500).json({ success: false, message: 'Could not create the company. Try again.' });
  }
};

// PATCH /api/companies/:companyId/setup  { level, workplace, business, extraFeatures }: how much of the app the company sees.
exports.updateSetup = async (req, res) => {
  try {
    const { error: invalid, columns } = setupColumns(req.body);
    if (invalid) return res.status(400).json({ success: false, message: invalid });
    if (!Object.keys(columns).length) return res.status(400).json({ success: false, message: 'Nothing to change.' });
    const { data: company, error } = await supabaseAdmin
      .from('companies')
      .update({ ...columns, updated_at: new Date().toISOString() })
      .eq('id', req.company.id)
      .select('id, level, workplace, business, extra_features')
      .single();
    if (error) throw error;
    res.status(200).json({ success: true, company });
  } catch (error) {
    console.error('Update Company Setup Error:', error.message);
    res.status(500).json({ success: false, message: 'Could not save this. Try again.' });
  }
};

// PATCH /api/companies/:companyId/work  { currency, stages, taskFields }: the company's own steps and details (docs/work-setup.md).
exports.updateWork = async (req, res) => {
  try {
    const { currency, stages, taskFields } = req.body;
    const refuse = (message) => res.status(400).json({ success: false, message });
    const columns = {};
    if (currency !== undefined) {
      if (!CURRENCIES.includes(currency)) return refuse(`Choose one of: ${CURRENCIES.join(', ')}.`);
      columns.currency = currency;
    }
    if (stages !== undefined) {
      const { error, value } = readStages(stages);
      if (error) return refuse(error);
      columns.stages = value;
    }
    if (taskFields !== undefined) {
      const { error, value } = readFields(taskFields);
      if (error) return refuse(error);
      columns.task_fields = value;
    }
    if (!Object.keys(columns).length) return refuse('Nothing to change.');
    const { data: company, error } = await supabaseAdmin
      .from('companies')
      .update({ ...columns, updated_at: new Date().toISOString() })
      .eq('id', req.company.id)
      .select('id, currency, stages, task_fields')
      .single();
    if (error) throw error;
    res.status(200).json({ success: true, company });
  } catch (error) {
    console.error('Update Work Error:', error.message);
    res.status(500).json({ success: false, message: 'Could not save this. Try again.' });
  }
};

// PATCH /api/companies/:companyId/permissions  { changes: { LEAVE_DECIDE: 'ADMIN' } }: who may do what (docs/permissions.md).
exports.updatePermissions = async (req, res) => {
  try {
    const { error: invalid, value } = changed(req.company, req.body.changes);
    if (invalid) return res.status(400).json({ success: false, message: invalid });
    const { data: company, error } = await supabaseAdmin
      .from('companies')
      .update({ permissions: value, updated_at: new Date().toISOString() })
      .eq('id', req.company.id)
      .select('id, permissions')
      .single();
    if (error) throw error;
    res.status(200).json({ success: true, company });
  } catch (error) {
    console.error('Update Permissions Error:', error.message);
    res.status(500).json({ success: false, message: 'Could not save this. Try again.' });
  }
};

// PUT /api/companies/:companyId/profile
exports.updateCompanyProfile = async (req, res) => {
  try {
    const { name, companyType, employeeCount, socialLinks } = req.body;

    const updates = { updated_at: new Date().toISOString() };

    const newType = companyType ? normalizeEnum(companyType, COMPANY_TYPES, upper) : undefined;
    if (companyType && !newType) {
      return res.status(400).json({ success: false, message: `Company type must be one of: ${COMPANY_TYPES.join(', ')}.` });
    }

    if (name !== undefined) {
      updates.name = words(name, 120);
      if (!updates.name) return res.status(400).json({ success: false, message: 'Company name is required.' });
    }
    Object.assign(updates, companyText(req.body));
    if (newType) updates.company_type = newType;
    if (employeeCount !== undefined) updates.employee_count = headcount(employeeCount);

    if (socialLinks) {
      updates.social_links = readSocials(socialLinks);
      if (!updates.social_links) return res.status(400).json({ success: false, message: 'The links could not be read.' });
    }

    if (req.file) {
      if (req.file.size > MAX_LOGO) {
        return res.status(400).json({ success: false, message: 'Logo file size exceeds 500 KB limit.' });
      }
      updates.logo = await storeLogo(req.file, req.company.id);
    }

    const { data: company, error } = await supabaseAdmin
      .from('companies')
      .update(updates)
      .eq('id', req.company.id)
      .select()
      .single();

    if (error) throw error;

    res.status(200).json({ success: true, message: 'Company profile saved.', company });
  } catch (error) {
    console.error('Update Company Profile Error:', error.message);
    res.status(500).json({ success: false, message: 'Could not save the company. Try again.' });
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
    res.status(200).json({ success: true, memberships: (await markPay(req.user.id, redactMemberships(memberships))).filter((m) => m.companies?.status !== 'CLOSED') });
  } catch (error) {
    console.error('Get My Companies Error:', error.message);
    res.status(500).json({ success: false, message: 'Could not load companies. Try again.' });
  }
};

// GET /api/companies/:companyId
exports.getCompanyDetails = async (req, res) => {
  try {
    const [{ data: departments, error: departmentsError }, { data: members, error: membersError }] = await Promise.all([
      supabaseAdmin.from('departments').select('*').eq('company_id', req.company.id),
      supabaseAdmin.from('company_members').select('*').eq('company_id', req.company.id).eq('status', 'ACTIVE'),
    ]);
    if (departmentsError || membersError) throw departmentsError || membersError;
    const company = { ...req.company, departments }; // read a moment ago, to check access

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
    res.status(500).json({ success: false, message: 'Could not load company details. Try again.' });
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
      .is('closing_at', null)
      .or(`username.ilike.%${cleanQuery}%,name.ilike.%${cleanQuery}%`)
      .limit(20);

    if (error) throw error;

    const filteredUsers = (users || []).filter(u => !existingIds.has(u.id));

    res.status(200).json({ success: true, users: filteredUsers });
  } catch (error) {
    console.error('Search Users Error:', error.message);
    res.status(500).json({ success: false, message: 'Could not search users. Try again.', users: [] });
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
      query = query.ilike('username', escapeLike(identifier)).is('closing_at', null);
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
    await tell(req.io, [target.id], {
      company_id: req.company.id,
      title: `Invitation to ${req.company.name}`,
      message: `${sender} invited you to join ${req.company.name} as ${role === 'EMPLOYEE' || role === 'ADMIN' || role === 'OWNER' ? 'an' : 'a'} ${role.toLowerCase()}.${message ? ` "${message}"` : ''}`,
      type: 'COMPANY_INVITATION',
      link: `/invites?token=${token}`, // only the recipient can read or use it
    }, { related_entity_id: invitation.id, entity_type: 'INVITATION', actor_id: req.user.id, meta: { invitationId: invitation.id, role } });

    return res.status(201).json({
      success: true,
      message: `Invite sent to ${target.name || target.username}.`,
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
    await tell(req.io, [invitation.sender_id], {
      company_id: invitation.company_id,
      title: accepting ? 'Invitation accepted' : 'Invitation declined',
      message: `${name} ${accepting ? 'joined' : 'declined your invitation to join'} ${invitation.companies?.name}.`,
      type: accepting ? 'INVITATION_ACCEPTED' : 'INVITATION_REJECTED',
      link: '/members',
    }, { actor_id: req.user.id });

    if (accepting) announce(req.io, invitation.company_id, 'company');
    return res.status(200).json({
      success: true,
      message: accepting ? 'You joined the company.' : 'Invitation declined.',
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

    if (departmentId !== undefined && (departmentId || null) !== current.department_id) {
      if (!canManage(req, current) && current.user_id !== req.user.id) return fail(403, 'You cannot change this member.');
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
      await endPay(req.company.id, member);
      await evictFromCompany(req.io, member.user_id, req.company.id);
    }

    if (updates.role) {
      await tell(req.io, [member.user_id], {
        company_id: req.company.id,
        title: 'Your role changed',
        message: `${req.user.name || 'The owner'} made you ${updates.role === 'MANAGER' ? 'a' : 'an'} ${updates.role.toLowerCase()} at ${req.company.name}.`,
        type: 'ROLE_CHANGED',
        link: '/members',
      }, { actor_id: req.user.id });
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

    await endPay(req.company.id, memberToRemove);
    await evictFromCompany(req.io, memberToRemove.user_id, req.company.id);

    await tell(req.io, [memberToRemove.user_id], {
      company_id: req.company.id,
      title: 'Removed from a company',
      message: `You are no longer part of ${req.company.name}.`,
      type: 'EMPLOYEE_REMOVED',
      link: '/dashboard',
    });

    res.status(200).json({
      success: true,
      message: 'Member has been removed from the workspace.',
    });
  } catch (error) {
    console.error('Remove Member Error:', error.message);
    res.status(500).json({ success: false, message: 'Could not remove member. Try again.' });
  }
};

// GET /api/companies/:companyId/invitations   (whoever invites)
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
    res.status(500).json({ success: false, message: 'Could not load invitations. Try again.' });
  }
};

// GET /api/companies/my-invites
exports.getMyInvitations = async (req, res) => {
  try {
    const { data, error } = await supabaseAdmin
      .from('invitations')
      .select('*, companies(name, id, unique_id, status)')
      .eq('recipient_user_id', req.user.id)
      .eq('status', 'PENDING')
      .gt('expires_at', new Date().toISOString())
      .order('created_at', { ascending: false });

    if (error) throw error;

    res.status(200).json({ success: true, invitations: data.filter((i) => isOpen(i.companies)) });
  } catch (error) {
    console.error('Get My Invitations Error:', error.message);
    res.status(500).json({ success: false, invitations: [], message: 'Could not load your invitations. Try again.' });
  }
};

// GET /api/companies/public/:companyId  — public company profile (authenticated users)
exports.getPublicCompany = async (req, res) => {
  try {
    const { companyId } = req.params;

    if (!isUuid(companyId)) {
      return res.status(404).json({ success: false, message: 'Company not found.' });
    }

    const [{ data: company, error }, { count: memberCount, error: memberError }, { data: myMembership, error: mineError }] = await Promise.all([
      supabaseAdmin
        .from('companies')
        .select('id, name, description, logo, industry, company_type, website, city, state, country, employee_count, social_links, verification_status, is_verified, created_at, unique_id, status')
        .eq('id', companyId)
        .maybeSingle(),
      // How many people it has, which everyone may see
      supabaseAdmin
        .from('company_members')
        .select('id', { count: 'exact', head: true })
        .eq('company_id', companyId)
        .eq('status', 'ACTIVE'),
      supabaseAdmin
        .from('company_members')
        .select('role')
        .eq('company_id', companyId)
        .eq('user_id', req.user.id)
        .eq('status', 'ACTIVE')
        .maybeSingle(),
    ]);
    if (error || memberError || mineError) throw error || memberError || mineError;
    if (!isOpen(company)) return res.status(404).json({ success: false, message: 'Company not found.' });

    const { status: _status, ...shown } = company;
    res.status(200).json({
      success: true,
      company: {
        ...shown,
        member_count: memberCount || 0,
        viewer_membership: myMembership || null,
      },
    });
  } catch (error) {
    console.error('Get Public Company Error:', error.message);
    res.status(500).json({ success: false, message: 'Could not load company profile. Try again.' });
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
    res.status(500).json({ success: false, message: 'Could not search companies. Try again.' });
  }
};
