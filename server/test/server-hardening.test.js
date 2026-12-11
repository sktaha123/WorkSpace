// Starts the real server as a child process with FAKE Supabase settings (nothing is contacted:
// 127.0.0.1:1 refuses connections), so these checks run offline and never touch the live project.
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { spawn, spawnSync } = require('node:child_process');

const SERVER_ENTRY = path.join(__dirname, '..', 'src', 'server.js');
const FAKE = {
  SUPABASE_URL: 'http://127.0.0.1:1',
  SUPABASE_ANON_KEY: 'anon-test',
  SUPABASE_SERVICE_ROLE_KEY: 'service-test',
  NODE_ENV: 'test',
  CLIENT_URL: 'http://localhost:5173',
};
// Keep any real keys from the developer's shell out of the child.
const cleanEnv = (extra) => ({ PATH: process.env.PATH, SystemRoot: process.env.SystemRoot, ...FAKE, ...extra });

const startServer = (port, extra = {}) => new Promise((resolve, reject) => {
  const child = spawn(process.execPath, [SERVER_ENTRY], { env: cleanEnv({ PORT: String(port), ...extra }), cwd: path.join(__dirname, '..') });
  let out = '';
  const onData = (d) => {
    out += d;
    if (out.includes('server_started')) resolve({ child, output: () => out });
  };
  child.stdout.on('data', onData);
  child.stderr.on('data', (d) => { out += d; });
  child.on('exit', (code) => reject(new Error(`server exited early (${code}): ${out}`)));
  setTimeout(() => reject(new Error('server did not start: ' + out)), 15000).unref();
});
const stop = (child) => new Promise((r) => { child.removeAllListeners('exit'); child.on('exit', r); child.kill(); });

test('the server refuses to start with a missing Supabase key and names it', () => {
  const r = spawnSync(process.execPath, [SERVER_ENTRY], {
    env: cleanEnv({ SUPABASE_SERVICE_ROLE_KEY: '', PORT: '5871' }), cwd: path.join(__dirname, '..'), encoding: 'utf8', timeout: 15000,
  });
  assert.equal(r.status, 1);
  assert.match(r.stderr, /startup_failed/);
  assert.match(r.stderr, /SUPABASE_SERVICE_ROLE_KEY is required/);
});

test('the server refuses to start in production without CLIENT_URL', () => {
  const r = spawnSync(process.execPath, [SERVER_ENTRY], {
    env: cleanEnv({ NODE_ENV: 'production', CLIENT_URL: '', PORT: '5872' }), cwd: path.join(__dirname, '..'), encoding: 'utf8', timeout: 15000,
  });
  assert.equal(r.status, 1);
  assert.match(r.stderr, /CLIENT_URL is required in production/);
});

test('liveness, readiness, request ids, body limit and rate limit on a running server', async () => {
  const port = 5873;
  const { child, output } = await startServer(port, { RATE_LIMIT_API_PER_MIN: '30' });
  const base = `http://127.0.0.1:${port}`;
  try {
    const health = await fetch(`${base}/api/health`);
    assert.equal(health.status, 200);
    assert.match(health.headers.get('x-request-id'), /^[0-9a-f-]{36}$/);

    const mine = await fetch(`${base}/api/health`, { headers: { 'X-Request-Id': 'my-trace-id-0001' } });
    assert.equal(mine.headers.get('x-request-id'), 'my-trace-id-0001');
    const evil = await fetch(`${base}/api/health`, { headers: { 'X-Request-Id': 'bad id with spaces' } });
    assert.notEqual(evil.headers.get('x-request-id'), 'bad id with spaces');

    const ready = await fetch(`${base}/api/ready`);
    assert.equal(ready.status, 503, 'database unreachable, so not ready');
    assert.deepEqual(await ready.json(), { status: 'unavailable' });

    const big = await fetch(`${base}/api/auth/login`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'x', password: 'y'.repeat(300 * 1024) }),
    });
    assert.equal(big.status, 413, 'bodies over 256kb are refused');

    const missing = await fetch(`${base}/api/does-not-exist`);
    assert.ok([401, 404].includes(missing.status));

    // 30 per minute: health and ready are exempt, so hammer a different route until it trips.
    let limited = 0;
    for (let i = 0; i < 60; i++) {
      const r = await fetch(`${base}/api/does-not-exist`);
      if (r.status === 429) limited++;
    }
    assert.ok(limited > 0, 'the general API limiter eventually answers 429');
    assert.equal((await fetch(`${base}/api/health`)).status, 200, 'health is never rate limited');

    const log = output();
    assert.match(log, /"msg":"request"/);
    assert.ok(!log.includes('yyyyyyyy'), 'request bodies are never logged');
  } finally {
    await stop(child);
  }
});
