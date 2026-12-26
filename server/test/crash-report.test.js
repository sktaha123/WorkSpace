const test = require('node:test');
const assert = require('node:assert/strict');
const { readReport } = require('../utils/crash-report');

const stack = 'TypeError: x\n    at Tasks (https://app.example/assets/Tasks-Ab12Cd34.js:1:2345)\n    at https://app.example/assets/index-Zz99Yy88.js:9:77';
const report = (message, page = '/tasks', at = stack) => readReport({ message, stack: at, page }, 'Mozilla/5.0 (Linux; Android 14) Chrome/120 Mobile Safari/537');

test('keeps the mistake and the place', () => {
  const r = report("TypeError: Cannot read properties of undefined (reading 'map')");
  assert.equal(r.p_message, "TypeError: Cannot read properties of undefined (reading 'map')");
  assert.equal(r.p_frames, 'Tasks-Ab12Cd34.js:1:2345\nindex-Zz99Yy88.js:9:77');
  assert.equal(r.p_device, 'Android, Chrome');
});

test('keeps nothing anyone wrote', () => {
  const all = [
    'SyntaxError: Unexpected token \'H\', "Hello Ravi, call me" is not valid JSON',
    'Error: ravi@example.com is wrong', 'Error: see https://x.co/r/secretkey now', 'Error: call 9812345678', "Error: 'Ravi Patil' is unknown", 'Error: "Ravi never closes this',
  ].map((m) => report(m).p_message).join(' | ');
  assert.doesNotMatch(all, /Ravi|ravi|secretkey|9812|Hello/);
  assert.equal(report('Error: a', '/users/ravi').p_page, '/users');
  assert.equal(report('Error: a', '/r/aB3dE').p_page, '/r');
  assert.equal(report('Error: a', '/').p_page, '/');
});

test('the same problem counts as one, also in a new version of the app', () => {
  const next = stack.replace('Ab12Cd34.js:1:2345', 'Qq_-77Rr.js:1:9999');
  assert.equal(report('Error: a').p_key, report('Error: a', '/tasks', next).p_key);
  assert.notEqual(report('Error: a').p_key, report('Error: b').p_key);
  assert.notEqual(report('Error: a').p_key, report('Error: a', '/chat').p_key);
});

test('leaves out what is not ours or not a report', () => {
  assert.equal(report('Error: a', '/tasks', 'at chrome-extension'), null);
  [undefined, null, {}, { message: { a: 1 }, stack: ['x'] }].forEach((body) => assert.equal(readReport(body), null));
  assert.ok(report('x'.repeat(5000)).p_message.length <= 300);
});
