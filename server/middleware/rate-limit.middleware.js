const rateLimit = require('express-rate-limit');

const options = { windowMs: 15 * 60 * 1000, standardHeaders: true, legacyHeaders: false };

const tooMany = (message) => ({ success: false, message });

// General per-IP ceiling for the whole API. A normal session makes a few requests per second at most,
// so the default is generous; it exists to stop scripted abuse, not to shape normal use.
// Tunable with RATE_LIMIT_API_PER_MIN. Needs TRUST_PROXY to see real client IPs behind Render.
const apiLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: Number(process.env.RATE_LIMIT_API_PER_MIN) || 300,
  standardHeaders: true,
  legacyHeaders: false,
  skip: (req) => req.path === '/health' || req.path === '/ready',
  message: tooMany('Too many requests. Please slow down and try again shortly.'),
});

// Per-user ceiling on uploads (multipart requests only). Mount it AFTER authenticateToken so req.user exists.
const uploadLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  limit: 40,
  standardHeaders: true,
  legacyHeaders: false,
  skip: (req) => !req.is('multipart/form-data'),
  keyGenerator: (req) => `user:${req.user?.id || 'unknown'}`,
  message: tooMany('Too many uploads. Please wait a few minutes and try again.'),
});

module.exports = {
  // Only failed sign-ins count.
  loginLimiter: rateLimit({ ...options, limit: 10, skipSuccessfulRequests: true }),
  lookupLimiter: rateLimit({ ...options, limit: 30 }),
  // Answers from customers, who have no account.
  answerLimiter: rateLimit({ ...options, limit: 30 }),
  apiLimiter,
  uploadLimiter,
};
