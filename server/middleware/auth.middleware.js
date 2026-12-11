const { supabaseAdmin } = require('../config/supabase');

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const profileById = (id) => supabaseAdmin.from('profiles').select('*').eq('id', id).maybeSingle();

// Reads the "sub" claim WITHOUT verifying the signature. Never trust it for access decisions:
// it is only a hint used to start a database read early.
const unverifiedSubject = (token) => {
  try {
    const payload = JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString('utf8'));
    return typeof payload.sub === 'string' && UUID.test(payload.sub) ? payload.sub : null;
  } catch {
    return null;
  }
};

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

    // Start the profile lookup while the token is verified, so the two network calls overlap.
    // The id comes from the token's unverified payload, so the result is used only if it
    // matches the id Supabase confirms below; otherwise the profile is fetched again.
    const claimedId = unverifiedSubject(token);
    const early = claimedId ? Promise.resolve(profileById(claimedId)) : null;
    if (early) early.catch(() => {}); // a rejection must not go unhandled if verification fails first

    // Verify token via Supabase
    const { data: { user }, error } = await supabaseAdmin.auth.getUser(token);

    if (error || !user) {
      return res.status(401).json({
        success: false,
        message: 'Invalid or expired access token.',
      });
    }

    // Profile from public.profiles
    const { data: profile } = await (early && claimedId === user.id ? early : profileById(user.id));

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

module.exports = { authenticateToken, requireSuperAdmin, unverifiedSubject };
