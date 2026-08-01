const { supabaseAdmin } = require('../config/supabase');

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
        .upsert({
          id: req.user.id,
          name: fallbackName,
          username: fallbackUsername,
          system_role: 'USER',
        }, { onConflict: 'id' })
        .select()
        .single();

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

    res.status(200).json({
      success: true,
      user: { ...profile, email: req.user.email },
      memberships: memberships || [],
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

// POST /api/auth/resolve-email — Safely resolves a user's email for username-based login
exports.resolveEmail = async (req, res) => {
  try {
    const { userId } = req.body;
    if (!userId) return res.status(400).json({ success: false, message: 'userId is required.' });

    const { data: { user }, error } = await supabaseAdmin.auth.admin.getUserById(userId);
    if (error || !user) {
      return res.status(404).json({ success: false, message: 'User not found.' });
    }

    res.status(200).json({ success: true, email: user.email });
  } catch (error) {
    console.error('Resolve Email Error:', error.message);
    res.status(500).json({ success: false, message: 'Error resolving email.' });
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
      const fileName = `avatars/${req.user.id}_${Date.now()}_${req.file.originalname}`;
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
