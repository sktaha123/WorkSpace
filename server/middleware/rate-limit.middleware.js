const rateLimit = require('express-rate-limit');

const options = { windowMs: 15 * 60 * 1000, standardHeaders: true, legacyHeaders: false };

module.exports = {
  // Only failed sign-ins count.
  loginLimiter: rateLimit({ ...options, limit: 10, skipSuccessfulRequests: true }),
  lookupLimiter: rateLimit({ ...options, limit: 30 }),
};
