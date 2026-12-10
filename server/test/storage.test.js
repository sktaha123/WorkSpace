const test = require('node:test');
const assert = require('node:assert/strict');

// The helper imports the Supabase client; fake values keep these tests offline.
process.env.SUPABASE_URL = process.env.SUPABASE_URL || 'http://127.0.0.1:1';
process.env.SUPABASE_ANON_KEY = process.env.SUPABASE_ANON_KEY || 'anon-test';
process.env.SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || 'service-test';

const {
  isLegacyUrl, privatePath, stripProof, signTaskProofs, signMessageFiles, PROOF_FIELDS,
} = require('../utils/storage');

test('isLegacyUrl recognises old public URLs only', () => {
  assert.equal(isLegacyUrl('https://x.supabase.co/storage/v1/object/public/worksphere-files/a.png'), true);
  assert.equal(isLegacyUrl('http://example.com/a.png'), true);
  assert.equal(isLegacyUrl('proof/c/t/1_a.png'), false);
  assert.equal(isLegacyUrl(null), false);
  assert.equal(isLegacyUrl(''), false);
  assert.equal(isLegacyUrl(42), false);
});

test('privatePath puts the company in the path and sanitises the file name', () => {
  const p = privatePath('proof', 'company-1', 'task-1', '../../etc/pass wd?.png');
  assert.match(p, /^proof\/company-1\/task-1\/\d+_[A-Za-z0-9._-]+$/);
  // The name cannot add path segments: exactly kind/company/owner/file.
  assert.equal(p.split('/').length, 4, 'no extra path segments');
  assert.ok(!p.includes(' '), 'no spaces');
});

test('stripProof removes proof fields, keeps the rest, and does not mutate', () => {
  const task = { id: 't', title: 'x', verification_image_url: 'proof/a', verification_note: 'n', status: 'REVIEW' };
  const out = stripProof(task);
  for (const key of PROOF_FIELDS) assert.equal(key in out, false);
  assert.equal(out.id, 't');
  assert.equal(out.status, 'REVIEW');
  assert.equal(task.verification_image_url, 'proof/a');
});

test('signTaskProofs passes legacy URLs and tasks without proof through unchanged', async () => {
  const legacy = 'https://x.supabase.co/storage/v1/object/public/worksphere-files/verifications/a.jpg';
  const tasks = [
    { id: '1', verification_image_url: legacy },
    { id: '2', verification_image_url: null },
    { id: '3' },
  ];
  const out = await signTaskProofs(tasks);
  assert.deepEqual(out, tasks);
});

test('signMessageFiles passes legacy URLs and plain messages through unchanged', async () => {
  const msgs = [{ id: 'a', file_url: 'https://example.com/f.pdf' }, { id: 'b', file_url: null }, { id: 'c' }];
  assert.deepEqual(await signMessageFiles(msgs), msgs);
});
