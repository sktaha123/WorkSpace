// Join by link: an Owner or Admin shares one link, people ask to join with it, and each one is accepted by hand
// (docs/join-by-link.md).
const crypto = require('crypto');
const { supabaseAdmin } = require('../config/supabase');
const { isUuid } = require('../utils/input');
const { announce } = require('../utils/live');
const { pushTo } = require('../utils/push');

const LINK_DAYS = 7;
const DECIDERS = ['OWNER', 'ADMIN'];
const LINK_FIELDS = 'token, created_at, expires_at';
const NOT_WORKING = 'This link no longer works. Ask for a new one.';

const nameOf = (person) => person?.name || person?.username || 'Someone';

const failed = (res, what, message, error) => {
  console.error(`${what} error:`, error.message);
  res.status(500).json({ success: false, message });
};

/** Saves the notices, shows them in open apps, and alerts phones. The change itself is done, so this never throws. */
const tell = async (req, userIds, alert) => {
  try {
    if (!userIds.length) return;
    const { data: sent, error } = await supabaseAdmin.from('notifications')
      .insert(userIds.map((userId) => ({ ...alert, user_id: userId, is_read: false }))).select();
    if (error) throw error;
    sent.forEach((notification) => req.io?.to(`user_${notification.user_id}`).emit('notification', notification));
    pushTo(userIds, alert);
  } catch (error) {
    console.error('Join notice error:', error.message);
  }
};

const activeMembers = async (companyId, filter) => {
  const { data, error } = await filter(supabaseAdmin
    .from('company_members').select('user_id, role').eq('company_id', companyId).eq('status', 'ACTIVE'));
  if (error) throw error;
  return data;
};

/** The link with its company, or null when it was turned off, ran out, or the company is suspended. */
const workingLink = async (token) => {
  if (typeof token !== 'string' || !/^[\w-]{24,64}$/.test(token)) return null;
  const { data, error } = await supabaseAdmin
    .from('join_links').select('created_at, expires_at, created_by, companies(id, name, status)').eq('token', token).maybeSingle();
  if (error) throw error;
  return data && new Date(data.expires_at) > new Date() && data.companies?.status !== 'SUSPENDED' ? data : null;
};

// ---- The company's side (Owner / Admin)

// GET /api/companies/:companyId/join-link
exports.getLink = async (req, res) => {
  try {
    const { data: link, error } = await supabaseAdmin
      .from('join_links').select(LINK_FIELDS).eq('company_id', req.company.id).maybeSingle();
    if (error) throw error;
    res.status(200).json({ success: true, link: link && new Date(link.expires_at) > new Date() ? link : null });
  } catch (error) {
    failed(res, 'Get join link', 'Could not load the link.', error);
  }
};

// POST /api/companies/:companyId/join-link   Replaces the last link, so there is never more than one.
exports.makeLink = async (req, res) => {
  try {
    const now = Date.now();
    const { data: link, error } = await supabaseAdmin.from('join_links').upsert({
      company_id: req.company.id,
      token: crypto.randomBytes(18).toString('base64url'),
      created_by: req.user.id,
      created_at: new Date(now).toISOString(),
      expires_at: new Date(now + LINK_DAYS * 24 * 60 * 60 * 1000).toISOString(),
    }, { onConflict: 'company_id' }).select(LINK_FIELDS).single();
    if (error) throw error;
    res.status(201).json({ success: true, link });
  } catch (error) {
    failed(res, 'Make join link', 'Could not make a link. Please try again.', error);
  }
};

// DELETE /api/companies/:companyId/join-link
exports.turnOffLink = async (req, res) => {
  try {
    const { error } = await supabaseAdmin.from('join_links').delete().eq('company_id', req.company.id);
    if (error) throw error;
    res.status(200).json({ success: true, message: 'The link is off.' });
  } catch (error) {
    failed(res, 'Turn off join link', 'Could not turn off the link. Please try again.', error);
  }
};

// GET /api/companies/:companyId/join-requests
exports.getRequests = async (req, res) => {
  try {
    const { data: requests, error } = await supabaseAdmin
      .from('join_requests').select('id, asked_at, person:profiles!join_requests_user_id_fkey(id, name, username, avatar_url)')
      .eq('company_id', req.company.id).eq('status', 'PENDING').order('asked_at');
    if (error) throw error;
    res.status(200).json({ success: true, requests });
  } catch (error) {
    failed(res, 'Get join requests', 'Could not load who wants to join.', error);
  }
};

// POST /api/companies/:companyId/join-requests/:requestId   { accept: true | false }
exports.decide = async (req, res) => {
  try {
    const { requestId } = req.params;
    const { accept } = req.body;
    if (typeof accept !== 'boolean') return res.status(400).json({ success: false, message: 'Accept or decline.' });

    let userId = null;
    if (isUuid(requestId)) {
      const { data, error } = accept
        ? await supabaseAdmin.rpc('accept_join_request', { p_request: requestId, p_company: req.company.id, p_by: req.user.id })
        : await supabaseAdmin.from('join_requests')
          .update({ status: 'DECLINED', decided_by: req.user.id, decided_at: new Date().toISOString() })
          .eq('id', requestId).eq('company_id', req.company.id).eq('status', 'PENDING').select('user_id').maybeSingle();
      if (error) throw error;
      userId = accept ? data : data?.user_id;
    }
    if (!userId) return res.status(409).json({ success: false, message: 'Someone has already answered this.' });

    await tell(req, [userId], accept
      ? { company_id: req.company.id, title: `Welcome to ${req.company.name}`, message: 'You were accepted. Your work is on Home.', type: 'JOIN_ACCEPTED', link: '/dashboard' }
      : { company_id: null, title: `${req.company.name} did not accept your request`, message: 'If this is a mistake, ask them for a new link.', type: 'JOIN_DECLINED', link: '/notifications' });
    res.status(200).json({ success: true, message: accept ? 'They are in.' : 'Declined.' });
  } catch (error) {
    failed(res, 'Decide join request', 'Could not save that. Please try again.', error);
  }
};

// ---- The new person's side

// GET /api/join/:token   Public: what the link is for, before signing in.
exports.previewLink = async (req, res) => {
  try {
    const link = await workingLink(req.params.token);
    if (!link) return res.status(404).json({ success: false, message: NOT_WORKING });
    // Named only while they may still invite.
    const [host] = link.created_by
      ? await activeMembers(link.companies.id, (q) => q.eq('user_id', link.created_by).in('role', DECIDERS)) : [];
    const { data: person } = host
      ? await supabaseAdmin.from('profiles').select('name, username').eq('id', host.user_id).maybeSingle() : { data: null };
    res.status(200).json({ success: true, company: link.companies.name, invitedBy: person ? nameOf(person) : null });
  } catch (error) {
    failed(res, 'Preview join link', 'Could not open the link. Please try again.', error);
  }
};

// POST /api/join/:token   Asks to join. Asking twice is the same as asking once.
exports.askToJoin = async (req, res) => {
  try {
    const link = await workingLink(req.params.token);
    if (!link) return res.status(404).json({ success: false, message: NOT_WORKING });
    const company = link.companies;
    const reply = (status) => res.status(200).json({ success: true, status, company: { id: company.id, name: company.name } });

    if ((await activeMembers(company.id, (q) => q.eq('user_id', req.user.id))).length) return reply('MEMBER');

    const mine = (q) => q.eq('company_id', company.id).eq('user_id', req.user.id);
    const { data: before, error: readError } = await mine(supabaseAdmin.from('join_requests').select('status, decided_at')).maybeSingle();
    if (readError) throw readError;
    if (before?.status === 'PENDING') return reply('ASKED');
    // Declined people cannot keep asking with the link they already have.
    if (before?.status === 'DECLINED' && new Date(before.decided_at) >= new Date(link.created_at)) {
      return res.status(403).json({ success: false, message: `${company.name} did not accept your request. Ask them for a new link.` });
    }

    const asked = { status: 'PENDING', asked_at: new Date().toISOString(), decided_by: null, decided_at: null };
    // Two taps at once: only the one that changed something alerts.
    const { data: saved, error } = before
      ? await mine(supabaseAdmin.from('join_requests').update(asked)).neq('status', 'PENDING').select('id')
      : await supabaseAdmin.from('join_requests')
        .upsert({ ...asked, company_id: company.id, user_id: req.user.id }, { onConflict: 'company_id,user_id', ignoreDuplicates: true }).select('id');
    if (error) throw error;

    if (saved.length) {
      const deciders = await activeMembers(company.id, (q) => q.in('role', DECIDERS)).catch(() => []);
      await tell(req, deciders.map((m) => m.user_id), {
        company_id: company.id,
        title: `${nameOf(req.user)} wants to join`,
        message: `They used the link for ${company.name}. Accept or decline them.`,
        type: 'JOIN_REQUEST',
        link: '/members',
      });
      announce(req.io, company.id, 'company');
    }
    reply('ASKED');
  } catch (error) {
    failed(res, 'Ask to join', 'Could not send your request. Please try again.', error);
  }
};

// GET /api/join/mine   Companies that have not answered this person yet.
exports.myRequests = async (req, res) => {
  try {
    const { data, error } = await supabaseAdmin
      .from('join_requests').select('id, asked_at, companies(name)').eq('user_id', req.user.id).eq('status', 'PENDING').order('asked_at');
    if (error) throw error;
    res.status(200).json({ success: true, requests: data.map((r) => ({ id: r.id, asked_at: r.asked_at, company: r.companies?.name })) });
  } catch (error) {
    failed(res, 'My join requests', 'Could not load your requests.', error);
  }
};
