const crypto = require('crypto');
const logger = require('../utils/logger');

// An incoming id is accepted only if it looks like a plain id, so a caller cannot inject
// log lines or oversized values. Anything else is replaced with a fresh UUID.
const SAFE_ID = /^[A-Za-z0-9_-]{8,64}$/;

const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi;
const OPAQUE_SEGMENT = /^[A-Za-z0-9_-]{24,}$/;

// Path for the log: no query string, UUIDs shown as :id, long opaque segments (tokens, codes) as :opaque.
const safePath = (originalUrl = '') => originalUrl
  .split('?')[0]
  .replace(UUID, ':id')
  .split('/')
  .map((seg) => (OPAQUE_SEGMENT.test(seg) ? ':opaque' : seg))
  .join('/')
  .slice(0, 200);

const requestId = (req, res, next) => {
  const incoming = req.headers['x-request-id'];
  req.id = typeof incoming === 'string' && SAFE_ID.test(incoming) ? incoming : crypto.randomUUID();
  res.setHeader('X-Request-Id', req.id);
  next();
};

// One structured line per finished request. Bodies, headers and query strings are never logged.
const accessLog = (req, res, next) => {
  const started = process.hrtime.bigint();
  res.on('finish', () => {
    const path = safePath(req.originalUrl);
    if (path === '/api/health' || path === '/api/ready') return;
    const ms = Number(process.hrtime.bigint() - started) / 1e6;
    const level = res.statusCode >= 500 ? 'error' : res.statusCode >= 400 ? 'warn' : 'info';
    logger[level]('request', {
      id: req.id,
      method: req.method,
      path,
      status: res.statusCode,
      ms: Math.round(ms * 10) / 10,
      user: req.user?.id,
    });
  });
  next();
};

module.exports = { requestId, accessLog, safePath, SAFE_ID };
