const test = require('node:test');
const assert = require('node:assert/strict');
const { validateEnv, assertEnv } = require('../config/env');

const base = {
  SUPABASE_URL: 'https://example.supabase.co',
  SUPABASE_ANON_KEY: 'anon',
  SUPABASE_SERVICE_ROLE_KEY: 'service',
};

test('a minimal development environment is valid', () => {
  const { errors, warnings } = validateEnv(base);
  assert.deepEqual(errors, []);
  assert.deepEqual(warnings, []);
});

test('each missing Supabase key is reported by name', () => {
  for (const key of Object.keys(base)) {
    const env = { ...base };
    delete env[key];
    const { errors } = validateEnv(env);
    assert.ok(errors.some((e) => e.startsWith(key)), `missing ${key}`);
  }
  assert.ok(validateEnv({ ...base, SUPABASE_ANON_KEY: '   ' }).errors.length >= 1, 'blank counts as missing');
});

test('SUPABASE_URL and CLIENT_URL must be http(s) URLs', () => {
  assert.ok(validateEnv({ ...base, SUPABASE_URL: 'not a url' }).errors.some((e) => e.includes('SUPABASE_URL')));
  assert.ok(validateEnv({ ...base, SUPABASE_URL: 'ftp://x.example' }).errors.some((e) => e.includes('SUPABASE_URL')));
  assert.ok(validateEnv({ ...base, CLIENT_URL: 'localhost:5173' }).errors.some((e) => e.includes('CLIENT_URL')));
  assert.deepEqual(validateEnv({ ...base, CLIENT_URL: 'http://localhost:5173' }).errors, []);
});

test('PORT, TRUST_PROXY and RATE_LIMIT_API_PER_MIN are range-checked; empty means unset', () => {
  assert.ok(validateEnv({ ...base, PORT: '0' }).errors.some((e) => e.includes('PORT')));
  assert.ok(validateEnv({ ...base, PORT: 'abc' }).errors.some((e) => e.includes('PORT')));
  assert.ok(validateEnv({ ...base, TRUST_PROXY: '-1' }).errors.some((e) => e.includes('TRUST_PROXY')));
  assert.ok(validateEnv({ ...base, TRUST_PROXY: '1.5' }).errors.some((e) => e.includes('TRUST_PROXY')));
  assert.ok(validateEnv({ ...base, RATE_LIMIT_API_PER_MIN: '5' }).errors.some((e) => e.includes('RATE_LIMIT')));
  assert.deepEqual(validateEnv({ ...base, PORT: '5000', TRUST_PROXY: '1', RATE_LIMIT_API_PER_MIN: '300' }).errors, []);
  assert.deepEqual(validateEnv({ ...base, PORT: '', TRUST_PROXY: '', RATE_LIMIT_API_PER_MIN: '' }).errors, []);
});

test('production needs CLIENT_URL and warns about http and a missing TRUST_PROXY', () => {
  const prod = { ...base, NODE_ENV: 'production' };
  assert.ok(validateEnv(prod).errors.some((e) => e.includes('CLIENT_URL')));
  const ok = validateEnv({ ...prod, CLIENT_URL: 'https://app.example.com', TRUST_PROXY: '1' });
  assert.deepEqual(ok.errors, []);
  assert.deepEqual(ok.warnings, []);
  const warn = validateEnv({ ...prod, CLIENT_URL: 'http://app.example.com' });
  assert.equal(warn.warnings.length, 2);
});

test('the test environment does not require CLIENT_URL', () => {
  assert.deepEqual(validateEnv({ ...base, NODE_ENV: 'test' }).errors, []);
});

test('assertEnv throws one readable error listing every problem, and returns warnings otherwise', () => {
  assert.throws(() => assertEnv({}), (err) => {
    assert.equal(err.code, 'INVALID_ENV');
    for (const key of Object.keys(base)) assert.ok(err.message.includes(key));
    return true;
  });
  assert.deepEqual(assertEnv(base), []);
});
