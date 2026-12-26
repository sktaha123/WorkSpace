const { whoIs, unverifiedSubject } = require('../utils/signed-in');

/**
 * Verifies the Supabase JWT from the Authorization header
 * and attaches the authenticated user to req.user.
 * Super Admin is a platform role stored in profiles.system_role;
 * clients cannot change it (see supabase/migrations).
 */
const authenticate = ({ closing = false } = {}) => async (req, res, next) => {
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

    const known = await whoIs(token);
    if (!known) {
      return res.status(401).json({
        success: false,
        message: 'Invalid or expired access token.',
      });
    }
    const { user, profile } = known;
    if (profile?.erased_at) return res.status(401).json({ success: false, message: 'This account was deleted.' });
    if (profile?.closing_at && !closing) {
      return res.status(403).json({ success: false, code: 'ACCOUNT_CLOSING', message: 'This account is being deleted. Open Goalstrand to keep it.' });
    }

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
    // 503, not 401: the app tries again instead of taking this for a signed-out session.
    return res.status(503).json({ success: false, message: 'Could not check who you are. Try again in a moment.' });
  }
};

const authenticateToken = authenticate();
/** Also lets someone in who is deleting their account: only to see that, and to change their mind. */
const authenticateClosing = authenticate({ closing: true });

const requireSuperAdmin = (req, res, next) => (
  req.user?.system_role === 'SUPER_ADMIN'
    ? next()
    : res.status(403).json({ success: false, message: 'Super Admin access required.' })
);

module.exports = { authenticateToken, authenticateClosing, requireSuperAdmin, unverifiedSubject };
