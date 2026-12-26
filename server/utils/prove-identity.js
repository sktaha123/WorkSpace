const { supabaseAdmin, createAuthClient } = require('../config/supabase');

const RECENT_MS = 10 * 60 * 1000;

/**
 * Before something that cannot be undone: is it really them, and not someone who picked up their phone? People with a
 * password type it again; people who sign in with Google must have done so in the last ten minutes.
 * Returns null, or { status, code, message } to answer with.
 */
const proveIdentity = async (userId, password) => {
  const { data, error } = await supabaseAdmin.auth.admin.getUserById(userId);
  if (error || !data?.user) throw error || new Error('User not found');
  const { user } = data;
  const providers = user.app_metadata?.providers || [user.app_metadata?.provider || 'email'];

  if (!providers.includes('email')) {
    return Date.now() - new Date(user.last_sign_in_at || 0).getTime() < RECENT_MS
      ? null
      : { status: 403, code: 'SIGN_IN_AGAIN', message: 'Sign in with Google again first, so we know it is you.' };
  }

  const wrong = { status: 400, code: 'WRONG_PASSWORD', message: 'That password is not right.' };
  if (typeof password !== 'string' || !password) return { ...wrong, message: 'Type your password.' };
  const client = createAuthClient();
  const { error: wrongPassword } = await client.auth.signInWithPassword({ email: user.email, password });
  if (wrongPassword) {
    if (wrongPassword.status === 400) return wrong;
    throw wrongPassword; // the sign-in service did not answer
  }
  await client.auth.signOut({ scope: 'local' }).catch(() => {}); // that was only a check
  return null;
};

module.exports = { proveIdentity };
