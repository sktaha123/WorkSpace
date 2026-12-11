const test = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const { requestId, accessLog, safePath } = require('../middleware/request-log.middleware');
const logger = require('../utils/logger');

const fakeRes = () => Object.assign(new EventEmitter(), {
  headers: {},
  statusCode: 200,
  setHeader(k, v) { this.headers[k] = v; },
});

test('requestId keeps a plain incoming id and sets the response header', () => {
  const req = { headers: { 'x-request-id': 'abc12345-req' } };
  const res = fakeRes();
  requestId(req, res, () => {});
  assert.equal(req.id, 'abc12345-req');
  assert.equal(res.headers['X-Request-Id'], 'abc12345-req');
});

test('requestId replaces ids that are unsafe, too short, too long or not a string', () => {
  for (const bad of ['short', 'has space in it', 'line\nbreak-injection', 'x'.repeat(65), '<script>alert(1)</script>', ['array-id-12345'], undefined]) {
    const req = { headers: { 'x-request-id': bad } };
    requestId(req, fakeRes(), () => {});
    assert.match(req.id, /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/, `replaced ${JSON.stringify(bad)}`);
  }
});

test('safePath drops the query string and masks UUIDs and long opaque segments', () => {
  assert.equal(safePath('/api/companies/3f5f6604-5e56-41ef-ba58-36820bd22a7a/tasks?token=secret&x=1'), '/api/companies/:id/tasks');
  assert.equal(safePath('/api/join/abcdefghijklmnopqrstuvwxyz0123'), '/api/join/:opaque');
  assert.equal(safePath('/api/health'), '/api/health');
  assert.equal(safePath(undefined), '');
  assert.equal(safePath('/' + 'a/'.repeat(300)).length, 200);
});

test('accessLog writes one JSON line per request with no body, header or query data', () => {
  const lines = [];
  const orig = { info: logger.info, warn: logger.warn, error: logger.error };
  logger.info = (msg, f) => lines.push({ level: 'info', msg, ...f });
  logger.warn = (msg, f) => lines.push({ level: 'warn', msg, ...f });
  logger.error = (msg, f) => lines.push({ level: 'error', msg, ...f });
  try {
    const run = (statusCode, originalUrl, extra = {}) => {
      const req = { id: 'rid-12345678', method: 'POST', originalUrl, ...extra };
      const res = fakeRes();
      res.statusCode = statusCode;
      accessLog(req, res, () => {});
      res.emit('finish');
    };
    run(200, '/api/companies/3f5f6604-5e56-41ef-ba58-36820bd22a7a/tasks?access_token=SECRET', { user: { id: 'u1' }, headers: { authorization: 'Bearer SECRET' }, body: { password: 'SECRET' } });
    run(404, '/api/nope');
    run(500, '/api/boom');
    run(200, '/api/health');
    run(200, '/api/ready?x=1');
  } finally {
    Object.assign(logger, orig);
  }
  assert.deepEqual(lines.map((l) => l.level), ['info', 'warn', 'error'], 'health and ready are not logged');
  assert.equal(lines[0].path, '/api/companies/:id/tasks');
  assert.equal(lines[0].user, 'u1');
  assert.equal(lines[0].id, 'rid-12345678');
  assert.equal(typeof lines[0].ms, 'number');
  assert.ok(!JSON.stringify(lines).includes('SECRET'));
});
