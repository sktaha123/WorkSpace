// Fail-fast validation of the environment, run before anything else starts.
// A missing key used to surface only when the first request needed it.

const isUrl = (value) => {
  try {
    const u = new URL(value);
    return u.protocol === 'http:' || u.protocol === 'https:';
  } catch {
    return false;
  }
};

/**
 * Pure function: returns { errors, warnings } for the given environment object.
 * Errors stop the server from starting. Warnings are logged.
 */
function validateEnv(env = process.env) {
  const errors = [];
  const warnings = [];
  const production = env.NODE_ENV === 'production';

  for (const key of ['SUPABASE_URL', 'SUPABASE_ANON_KEY', 'SUPABASE_SERVICE_ROLE_KEY']) {
    if (!env[key] || !String(env[key]).trim()) errors.push(`${key} is required.`);
  }
  if (env.SUPABASE_URL && !isUrl(env.SUPABASE_URL)) errors.push('SUPABASE_URL must be an http(s) URL.');

  if (env.PORT !== undefined && env.PORT !== '') {
    const port = Number(env.PORT);
    if (!Number.isInteger(port) || port < 1 || port > 65535) errors.push('PORT must be an integer between 1 and 65535.');
  }

  if (env.TRUST_PROXY !== undefined && env.TRUST_PROXY !== '') {
    const hops = Number(env.TRUST_PROXY);
    if (!Number.isInteger(hops) || hops < 0 || hops > 10) errors.push('TRUST_PROXY must be a whole number of proxies (0-10).');
  }

  if (env.RATE_LIMIT_API_PER_MIN !== undefined && env.RATE_LIMIT_API_PER_MIN !== '') {
    const n = Number(env.RATE_LIMIT_API_PER_MIN);
    if (!Number.isInteger(n) || n < 10) errors.push('RATE_LIMIT_API_PER_MIN must be a whole number of at least 10.');
  }

  if (env.CLIENT_URL && !isUrl(env.CLIENT_URL)) errors.push('CLIENT_URL must be an http(s) URL.');

  if (Boolean(env.VAPID_PUBLIC_KEY) !== Boolean(env.VAPID_PRIVATE_KEY)) {
    warnings.push('Phone alerts are off: they need both VAPID_PUBLIC_KEY and VAPID_PRIVATE_KEY.');
  }

  if (production) {
    if (!env.CLIENT_URL) errors.push('CLIENT_URL is required in production (it is the only allowed browser origin).');
    else if (!String(env.CLIENT_URL).startsWith('https://')) warnings.push('CLIENT_URL is not https in production.');
    if (!env.TRUST_PROXY) warnings.push('TRUST_PROXY is empty in production: rate limits will see the proxy IP, not the client IP.');
  }

  return { errors, warnings };
}

/** Throws a single readable error if the environment is invalid. Returns the warnings. */
function assertEnv(env = process.env) {
  const { errors, warnings } = validateEnv(env);
  if (errors.length) {
    const err = new Error(`Invalid environment:\n - ${errors.join('\n - ')}`);
    err.code = 'INVALID_ENV';
    throw err;
  }
  return warnings;
}

module.exports = { validateEnv, assertEnv };
