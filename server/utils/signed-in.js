const { supabaseAdmin } = require('../config/supabase');

// A screen sends several requests at once, and each would ask who this is over the network. The answer is kept for a
// moment, so a signed-out session or a changed platform role is noticed within this time. Whether someone belongs to
// a company is never kept: that is read on every request (tenant.middleware.js).
const KEEP_MS = 20 * 1000;
const MAX_KEPT = 2000;
const kept = new Map(); // token -> { until, userId, answer }

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const profileById = (id) => supabaseAdmin.from('profiles').select('*').eq('id', id).maybeSingle();

/** What a token says about itself, WITHOUT checking its signature. A hint only: never decide access on it. */
const claimsOf = (token) => {
  try {
    return JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString('utf8')) || {};
  } catch {
    return {};
  }
};
const unverifiedSubject = (token) => {
  const { sub } = claimsOf(token);
  return typeof sub === 'string' && UUID.test(sub) ? sub : null;
};

/** Supabase could not be asked, which says nothing about the token. */
const isOutage = (error) => error.name === 'AuthRetryableFetchError' || error.status >= 500 || error.status === 429;

const ask = async (token) => {
  // Start the profile lookup while the token is verified, so the two network calls overlap. The id comes from the
  // unverified token, so the result is used only if it matches the id Supabase confirms below.
  const claimedId = unverifiedSubject(token);
  const early = claimedId ? Promise.resolve(profileById(claimedId)) : null;
  early?.catch(() => {}); // a rejection must not go unhandled if verification fails first

  const { data, error } = await supabaseAdmin.auth.getUser(token);
  if (error && isOutage(error)) throw error;
  if (error || !data?.user) return null;
  const { user } = data;
  const { data: profile, error: profileError } = await (early && claimedId === user.id ? early : profileById(user.id));
  return { user, profile, complete: !profileError };
};

/** { user, profile } of a valid token, or null. Throws when it could not be checked. */
const whoIs = async (token) => {
  const now = Date.now();
  const known = kept.get(token);
  if (known && known.until > now) return known.answer;

  const expires = Number(claimsOf(token).exp) * 1000 || now;
  if (kept.size >= MAX_KEPT) kept.clear();
  const entry = { until: Math.min(now + KEEP_MS, expires), userId: unverifiedSubject(token), answer: ask(token) };
  kept.set(token, entry);
  const drop = () => { if (kept.get(token) === entry) kept.delete(token); };
  // Only a full, good answer is worth keeping.
  entry.answer.then((answer) => { if (!answer?.complete) drop(); }, drop);
  return entry.answer;
};

/** After a change to someone's profile, so that their next request sees it. */
const forgetUser = (userId) => {
  for (const [token, entry] of kept) if (entry.userId === userId) kept.delete(token);
};

module.exports = { whoIs, forgetUser, unverifiedSubject };
