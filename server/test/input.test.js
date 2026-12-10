const test = require('node:test');
const assert = require('node:assert/strict');
const { isUuid, escapeLike, hasStar, toSearchTerm, isHttpsUrl, safeFileName } = require('../utils/input');

test('isUuid accepts UUIDs only', () => {
  assert.equal(isUuid('3f2b8c1e-4d5a-4b6c-8d7e-9f0a1b2c3d4e'), true);
  assert.equal(isUuid('3f2b8c1e'), false);
  assert.equal(isUuid("x,id.eq.1"), false);
  assert.equal(isUuid(undefined), false);
});

test('escapeLike neutralises LIKE wildcards; hasStar flags PostgREST wildcards', () => {
  assert.equal(escapeLike('a%b_c\\d'), 'a\\%b\\_c\\\\d');
  assert.equal(hasStar('j*'), true);
  assert.equal(hasStar('john'), false);
});

test('toSearchTerm removes filter syntax and caps length', () => {
  assert.equal(toSearchTerm('john,role.eq.OWNER)'), 'johnrole.eq.OWNER');
  assert.equal(toSearchTerm('  a*b%  '), 'ab');
  assert.equal(toSearchTerm("it's (me)"), 'its me');
  assert.equal(toSearchTerm('x'.repeat(200)).length, 64);
  assert.equal(toSearchTerm(null), '');
  assert.equal(toSearchTerm('a_b'), 'a\\_b');
});

test('isHttpsUrl rejects script and plain http links', () => {
  assert.equal(isHttpsUrl('https://drive.google.com/file/d/1'), true);
  assert.equal(isHttpsUrl('http://example.com'), false);
  assert.equal(isHttpsUrl('javascript:alert(1)'), false);
  assert.equal(isHttpsUrl('not a url'), false);
});

test('safeFileName strips path characters', () => {
  assert.equal(safeFileName('../../etc/passwd'), '.._.._etc_passwd');
  assert.equal(safeFileName('my file (1).png'), 'my_file__1_.png');
  assert.ok(safeFileName('a'.repeat(300)).length <= 100);
});
