const crypto = require('crypto');
const { supabaseAdmin, createAuthClient } = require('../config/supabase');
const { escapeLike, hasStar, safeFileName, words } = require('../utils/input');
const { redactMemberships } = require('../utils/access');
const { markPay } = require('../utils/pay');
const { closesOn } = require('../config/account');
const { erasedOn } = require('../config/closing');
const { forgetUser } = require('../utils/signed-in');

const findProfileByUsername = async (username) => {
  if (!username || username.length > 64 || hasStar(username)) return null;
  const { data, error } = await supabaseAdmin
    .from('profiles')
    .select('id')
    .ilike('username', escapeLike(username))
    .limit(2);
  if (error) throw error;
  return data.length === 1 ? data[0] : null;
};

// POST /api/auth/login  (username sign-in; email sign-in stays in the browser)
exports.loginWithUsername = async (req, res) => {
  const invalid = () => res.status(401).json({ success: false, message: 'Invalid username or password.' });
  try {
    const username = String(req.body?.username || '').trim();
    const password = String(req.body?.password || '');
    if (!username || !password) return invalid();

    const profile = await findProfileByUsername(username);
    let email = null;
    if (profile) {
      const { data } = await supabaseAdmin.auth.admin.getUserById(profile.id);
      email = data?.user?.email || null;
    }

    // Unknown usernames still attempt a sign-in, to keep timing similar.
    const { data, error } = await createAuthClient().auth.signInWithPassword({
      email: email || `unknown-${crypto.randomUUID()}@invalid.test`,
      password,
    });
    if (error || !data.session) return invalid();

    const { access_token, refresh_token } = data.session;
    return res.json({ success: true, session: { access_token, refresh_token } });
  } catch (err) {
    console.error('Username login error:', err.message);
    return res.status(500).json({ success: false, message: 'Sign-in failed.' });
  }
};

// POST /api/auth/username-available
exports.usernameAvailable = async (req, res) => {
  try {
    const username = String(req.body?.username || '').trim().toLowerCase();
    if (!/^[a-z0-9_.]{3,24}$/.test(username)) {
      return res.status(400).json({ success: false, message: 'Use 3-24 letters, numbers, dots or underscores.' });
    }
    return res.json({ success: true, available: !(await findProfileByUsername(username)) });
  } catch (err) {
    console.error('Username check error:', err.message);
    return res.status(500).json({ success: false, message: 'Could not check username.' });
  }
};

/** The person's profile. A row that is missing, or has no name yet, is completed from what they signed up with. */
const completeProfile = async (person) => {
  const { data: profile, error } = await supabaseAdmin.from('profiles').select('*').eq('id', person.id).maybeSingle();
  if (error) throw error;
  if (profile?.name?.trim() && profile.username?.trim()) return profile;

  const meta = person.user_metadata || {};
  const name = profile?.name?.trim() || meta.name || person.email?.split('@')[0] || 'User';
  const username = profile?.username?.trim() || meta.username || `${name.toLowerCase().replace(/[^a-z0-9]/g, '')}_${person.id.slice(0, 4)}`;
  const { data: saved, error: saveError } = await (profile
    ? supabaseAdmin.from('profiles').update({ name, username, updated_at: new Date().toISOString() }).eq('id', person.id).select().maybeSingle()
    // Never reset an existing row, for example one that was made this moment.
    : supabaseAdmin.from('profiles').upsert({ id: person.id, name, username }, { onConflict: 'id', ignoreDuplicates: true }).select().maybeSingle());
  if (saveError) console.error('Complete Profile Error:', saveError.message);
  forgetUser(person.id);
  return saved || { system_role: 'USER', ...profile, id: person.id, name, username };
};

// GET /api/auth/profile: who I am and which companies I am in. The app starts with it.
exports.getProfile = async (req, res) => {
  try {
    const [profile, { data: memberships, error }, { data: managed, error: managedError }] = await Promise.all([
      completeProfile(req.user),
      supabaseAdmin.from('company_members').select('*, companies(*)').eq('user_id', req.user.id).eq('status', 'ACTIVE'),
      // Running a department is a position, not a role, so say where this person holds one.
      supabaseAdmin.from('departments').select('company_id').eq('manager_id', req.user.id),
    ]);
    if (error || managedError) throw error || managedError;
    const { closing: _undo, erased_at: _erased, closing_at: closingAt, ...person } = profile;
    const managing = new Set(managed.map((d) => d.company_id));

    res.status(200).json({
      success: true,
      user: { ...person, email: req.user.email, closes_on: closingAt ? closesOn(closingAt) : null },
      memberships: (await markPay(req.user.id, redactMemberships(memberships)))
        .filter((m) => m.companies?.status !== 'CLOSED')
        .map((m) => ({ ...m, manages_department: managing.has(m.company_id) })),
      // For their owners, who can open them again (docs/close-company.md)
      closed_companies: memberships.filter((m) => m.role === 'OWNER' && m.companies?.status === 'CLOSED')
        .map(({ companies: c }) => ({ id: c.id, name: c.name, logo: c.logo, erased_on: erasedOn(c.closed_at) }))
        .filter((c) => new Date(c.erased_on) > new Date()),
    });
  } catch (error) {
    // Never an empty list instead: the app would tell someone that they have no company.
    console.error('Get Profile Error:', error.message);
    res.status(503).json({ success: false, message: 'Could not load your profile. Try again in a moment.' });
  }
};

// PUT /api/auth/profile
exports.updateProfile = async (req, res) => {
  try {
    const { name, bio, skills, phone } = req.body;

    const updates = {};
    if (name !== undefined) {
      updates.name = words(name, 100);
      if (!updates.name) return res.status(400).json({ success: false, message: 'Write your name.' });
    }
    if (bio !== undefined) updates.bio = words(bio, 1000);
    if (skills !== undefined) updates.skills = words(skills, 500);
    if (phone !== undefined) updates.phone = words(phone, 40);
    if (req.body.avatar_url === null) updates.avatar_url = null; // the photo was removed
    updates.updated_at = new Date().toISOString();

    // Handle avatar upload to Supabase Storage
    if (req.file) {
      const fileName = `avatars/${req.user.id}_${Date.now()}_${safeFileName(req.file.originalname)}`;
      const { error: uploadError } = await supabaseAdmin.storage
        .from('worksphere-avatars')
        .upload(fileName, req.file.buffer, {
          contentType: req.file.mimetype,
          upsert: true,
        });
      if (uploadError) throw uploadError;

      const { data: publicUrl } = supabaseAdmin.storage
        .from('worksphere-avatars')
        .getPublicUrl(fileName);
      updates.avatar_url = publicUrl.publicUrl;
    }

    const { data: profile, error } = await supabaseAdmin
      .from('profiles')
      .update(updates)
      .eq('id', req.user.id)
      .select()
      .single();

    if (error) throw error;
    forgetUser(req.user.id);

    res.status(200).json({ success: true, message: 'Profile saved', user: profile });
  } catch (error) {
    console.error('Update Profile Error:', error.message);
    res.status(500).json({ success: false, message: 'Could not save profile. Try again.' });
  }
};
