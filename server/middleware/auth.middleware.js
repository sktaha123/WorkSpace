const { supabaseAdmin } = require('../config/supabase');

const SUPER_ADMIN_EMAILS = ['shaikhtaha10102006@gmail.com'];

/**
 * Verifies the Supabase JWT from Authorization header
 * and attaches the authenticated user to req.user
 */
const authenticateToken = async (req, res, next) => {
  try {
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.startsWith('Bearer ')
      ? authHeader.split(' ')[1]
      : null;

    if (!token) {
      return res.status(401).json({
        success: false,
        message: 'Authentication required. No token provided.',
      });
    }

    // Verify token via Supabase
    const { data: { user }, error } = await supabaseAdmin.auth.getUser(token);

    if (error || !user) {
      return res.status(401).json({
        success: false,
        message: 'Invalid or expired access token.',
      });
    }

    // Fetch profile from public.profiles table
    const { data: profile } = await supabaseAdmin
      .from('profiles')
      .select('*')
      .eq('id', user.id)
      .maybeSingle();

    const isSuperAdminEmail = SUPER_ADMIN_EMAILS.includes(user.email?.toLowerCase());

    req.user = {
      id: user.id,
      email: user.email,
      user_metadata: user.user_metadata || {},
      ...profile,
      system_role: isSuperAdminEmail ? 'SUPER_ADMIN' : (profile?.system_role || 'USER'),
    };

    next();
  } catch (error) {
    console.error('Auth Middleware Error:', error.message);
    return res.status(500).json({ success: false, message: 'Authentication server error.' });
  }
};

module.exports = { authenticateToken, SUPER_ADMIN_EMAILS };
