const test = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const { areaOf, announceWhenDone } = require('../utils/live');

const change = (method, url, statusCode) => {
  const sent = [];
  const res = Object.assign(new EventEmitter(), { statusCode: 200 });
  const io = { to: (room) => ({ emit: (event, body) => sent.push({ room, event, body }) }) };
  announceWhenDone({ method, originalUrl: url, company: { id: 'c1' }, io }, res);
  res.statusCode = statusCode;
  res.emit('finish');
  return sent;
};

test('areaOf names the part of the company a request touches', () => {
  assert.equal(areaOf('/api/companies/c1/tasks/9/status?x=1'), 'tasks');
  assert.equal(areaOf('/api/companies/c1/okrs/objectives'), 'okrs');
  assert.equal(areaOf('/api/companies/c1/members/m1'), 'company');
  assert.equal(areaOf('/api/companies/c1'), 'company');
});

test('a successful change is announced to that company only, without data', () => {
  assert.deepEqual(change('PATCH', '/api/companies/c1/tasks/9/status', 200), [
    { room: 'company_c1', event: 'company_changed', body: { companyId: 'c1', area: 'tasks' } },
  ]);
});

test('reads, failed changes and chat are not announced', () => {
  assert.deepEqual(change('GET', '/api/companies/c1/tasks', 200), []);
  assert.deepEqual(change('POST', '/api/companies/c1/tasks', 403), []);
  assert.deepEqual(change('POST', '/api/companies/c1/communication/chats/1/messages', 200), []);
});
