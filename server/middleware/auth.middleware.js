const { supabaseAdmin } = require('../config/supabase');

/**
 * Verifies the Supabase JWT from the Authorization header
 * and attaches the authenticated user to req.user.
 * Super Admin is a platform role stored in profiles.system_role;
 * clients cannot change it (see supabase/migrations).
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

    req.accessToken = token;
    req.user = {
      id: user.id,
      email: user.email,
      user_metadata: user.user_metadata || {},
      ...profile,
      system_role: profile?.system_role === 'SUPER_ADMIN' ? 'SUPER_ADMIN' : 'USER',
    };

    next();
  } catch (error) {
    console.error('Auth Middleware Error:', error.message);
    return res.status(500).json({ success: false, message: 'Authentication server error.' });
  }
};

const requireSuperAdmin = (req, res, next) => (
  req.user?.system_role === 'SUPER_ADMIN'
    ? next()
    : res.status(403).json({ success: false, message: 'Super Admin access required.' })
);

module.exports = { authenticateToken, requireSuperAdmin };
