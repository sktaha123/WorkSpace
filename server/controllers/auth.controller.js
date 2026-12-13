const crypto = require('crypto');
const { supabaseAdmin, createAuthClient } = require('../config/supabase');
const { escapeLike, hasStar, safeFileName } = require('../utils/input');
const { redactMemberships } = require('../utils/access');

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

// GET /api/auth/profile
exports.getProfile = async (req, res) => {
  try {
    let { data: profile, error } = await supabaseAdmin
      .from('profiles')
      .select('*')
      .eq('id', req.user.id)
      .single();

    // If profile row doesn't exist yet, auto-create it from auth metadata
    if (error || !profile) {
      const userMeta = req.user.user_metadata || {};
      const fallbackName = userMeta.name || req.user.name || req.user.email?.split('@')[0] || 'User';
      const fallbackUsername = userMeta.username || req.user.username || `${fallbackName.toLowerCase().replace(/[^a-z0-9]/g, '')}_${req.user.id.substring(0, 4)}`;

      const { data: newProfile } = await supabaseAdmin
        .from('profiles')
        // Never reset an existing row: a transient read error above must not
        // overwrite a Super Admin's role.
        .upsert({
          id: req.user.id,
          name: fallbackName,
          username: fallbackUsername,
        }, { onConflict: 'id', ignoreDuplicates: true })
        .select()
        .maybeSingle();

      profile = newProfile || {
        id: req.user.id,
        name: fallbackName,
        username: fallbackUsername,
        system_role: 'USER',
      };
    } else {
      const resolvedName = profile.name?.trim() || req.user.user_metadata?.name || req.user.email?.split('@')[0] || 'User';
      const resolvedUsername = profile.username?.trim() || req.user.user_metadata?.username || req.user.email?.split('@')[0] || 'user';

      if (!profile.name || !profile.username) {
        const { data: updatedProfile } = await supabaseAdmin
          .from('profiles')
          .update({
            name: resolvedName,
            username: resolvedUsername,
            updated_at: new Date().toISOString(),
          })
          .eq('id', req.user.id)
          .select()
          .single();

        profile = updatedProfile || { ...profile, name: resolvedName, username: resolvedUsername };
      }
    }

    // Fetch company memberships
    const { data: memberships } = await supabaseAdmin
      .from('company_members')
      .select('*, companies(*)')
      .eq('user_id', req.user.id)
      .eq('status', 'ACTIVE');

    // Running a department is a position, not a role, so say where this person holds one.
    const { data: managed } = await supabaseAdmin.from('departments').select('company_id').eq('manager_id', req.user.id);
    const managing = new Set((managed || []).map((d) => d.company_id));

    res.status(200).json({
      success: true,
      user: { ...profile, email: req.user.email },
      memberships: redactMemberships(memberships)
        .map((m) => ({ ...m, manages_department: managing.has(m.company_id) })),
    });
  } catch (error) {
    console.error('Get Profile Error:', error.message);
    const userMeta = req.user?.user_metadata || {};
    // Even if database query throws, return fallback user object so auth succeeds
    res.status(200).json({
      success: true,
      user: {
        id: req.user.id,
        email: req.user.email,
        name: userMeta.name || req.user.email?.split('@')[0] || 'User',
        username: userMeta.username || req.user.email?.split('@')[0] || 'user',
        system_role: 'USER',
      },
      memberships: [],
    });
  }
};

// PUT /api/auth/profile
exports.updateProfile = async (req, res) => {
  try {
    const { name, bio, skills, phone } = req.body;

    const updates = {};
    if (name) updates.name = name;
    if (bio !== undefined) updates.bio = bio;
    if (skills !== undefined) updates.skills = skills;
    if (phone !== undefined) updates.phone = phone;
    updates.updated_at = new Date().toISOString();

    // Handle avatar upload to Supabase Storage
    if (req.file) {
      const fileName = `avatars/${req.user.id}_${Date.now()}_${safeFileName(req.file.originalname)}`;
      const { data: uploadData, error: uploadError } = await supabaseAdmin.storage
        .from('worksphere-avatars')
        .upload(fileName, req.file.buffer, {
          contentType: req.file.mimetype,
          upsert: true,
        });

      if (!uploadError) {
        const { data: publicUrl } = supabaseAdmin.storage
          .from('worksphere-avatars')
          .getPublicUrl(fileName);
        updates.avatar_url = publicUrl.publicUrl;
      }
    }

    const { data: profile, error } = await supabaseAdmin
      .from('profiles')
      .update(updates)
      .eq('id', req.user.id)
      .select()
      .single();

    if (error) throw error;

    res.status(200).json({ success: true, message: 'Profile updated successfully.', user: profile });
  } catch (error) {
    console.error('Update Profile Error:', error.message);
    res.status(500).json({ success: false, message: 'Error updating profile.' });
  }
};
