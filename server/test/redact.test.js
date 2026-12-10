const test = require('node:test');
const assert = require('node:assert/strict');

// access.js imports the Supabase client; fake values keep this test offline.
process.env.SUPABASE_URL = process.env.SUPABASE_URL || 'http://127.0.0.1:1';
process.env.SUPABASE_ANON_KEY = process.env.SUPABASE_ANON_KEY || 'anon-test';
process.env.SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || 'service-test';

const { redactCompany, redactMemberships } = require('../utils/access');

const company = { id: 'c1', name: 'Acme', invite_code: 'INV-123' };

test('redactCompany keeps the invite code for Owners and Admins only', () => {
  assert.equal(redactCompany(company, 'OWNER').invite_code, 'INV-123');
  assert.equal(redactCompany(company, 'ADMIN').invite_code, 'INV-123');
  for (const role of ['MANAGER', 'EMPLOYEE', undefined]) {
    const out = redactCompany(company, role);
    assert.equal('invite_code' in out, false, `role ${role}`);
    assert.equal(out.name, 'Acme');
  }
  assert.equal(company.invite_code, 'INV-123', 'input is not mutated');
  assert.equal(redactCompany(null, 'OWNER'), null);
});

test('redactMemberships applies each membership role to its own company', () => {
  const out = redactMemberships([
    { role: 'OWNER', companies: { ...company, id: 'a' } },
    { role: 'EMPLOYEE', companies: { ...company, id: 'b' } },
    { role: 'EMPLOYEE' },
  ]);
  assert.equal(out[0].companies.invite_code, 'INV-123');
  assert.equal('invite_code' in out[1].companies, false);
  assert.deepEqual(out[2], { role: 'EMPLOYEE' });
  assert.deepEqual(redactMemberships(null), []);
});
