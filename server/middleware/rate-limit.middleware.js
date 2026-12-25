const rateLimit = require('express-rate-limit');
const { unverifiedSubject } = require('../utils/signed-in');

const options = { windowMs: 15 * 60 * 1000, standardHeaders: true, legacyHeaders: false };

const tooMany = (message) => ({ success: false, message });

// Ceilings for the whole API. They exist to stop scripted abuse, not to shape normal use. A whole office shares one
// address, and one change makes every open screen in it load again, so the limit is per person at that address
// (tunable with RATE_LIMIT_API_PER_MIN), with a higher one for the address itself. The person is read from the
// unverified token: someone who invents people only reaches the limit of their address.
// Needs TRUST_PROXY to see real client IPs behind Render.
const PER_MINUTE = Number(process.env.RATE_LIMIT_API_PER_MIN) || 300;
const perMinute = (limit, keyGenerator) => rateLimit({
  windowMs: 60 * 1000,
  limit,
  ...(keyGenerator && { keyGenerator }),
  standardHeaders: true,
  legacyHeaders: false,
  skip: (req) => req.path === '/health' || req.path === '/ready',
  message: tooMany('Too many requests. Please slow down and try again shortly.'),
});
const apiLimiter = [
  perMinute(PER_MINUTE * 10),
  perMinute(PER_MINUTE, (req) => `${req.ip}|${unverifiedSubject(String(req.headers.authorization || '').slice(7)) || ''}`),
];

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
