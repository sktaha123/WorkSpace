const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const config = require.resolve('../config/supabase');
require.cache[config] = { id: config, filename: config, loaded: true, exports: { supabaseAdmin: {} } };
const { readCustomer } = require('../controllers/customer.controller');
const client = import(pathToFileURL(path.resolve(__dirname, '../../client/src/utils/customers.js')));

test('a customer needs a name, and only what was sent changes', () => {
  assert.deepEqual(readCustomer({ name: ' Sharma   Clinic ', phone: ' 98765 43210 ', note: '' }, { creating: true }).value, { name: 'Sharma Clinic', phone: '98765 43210', note: null });
  assert.ok(readCustomer({ phone: '98765' }, { creating: true }).error);
  assert.deepEqual(readCustomer({ phone: '' }).value, { phone: null });
  assert.ok(readCustomer({ name: ' ' }).error);
  assert.ok(readCustomer({ name: 'x'.repeat(81) }).error);
});

test('a phone number is a phone number', () => {
  ['98765 43210', '+91 98765-43210', '022 2640 1234', '(022) 26401234'.slice(1)].forEach((phone) => assert.equal(readCustomer({ phone }).error, undefined, phone));
  ['call Ravi', '12', '1'.repeat(16), '98765<b>', 5].forEach((phone) => assert.ok(readCustomer({ phone }).error || readCustomer({ phone }).value.phone === null, String(phone)));
});

test('WhatsApp gets a number with its country, or none', async () => {
  const { whatsappNumber, whatsappUrl, callUrl, matching } = await client;
  assert.deepEqual(['98765 43210', '098765 43210', '+44 20 7946 0958', '00971 50 123 4567', '91 98765 43210', '26401234', null].map(whatsappNumber),
    ['919876543210', '919876543210', '442079460958', '971501234567', '919876543210', null, null]);
  assert.equal(whatsappUrl(null, 'Hi & bye'), 'https://wa.me/?text=Hi%20%26%20bye');
  assert.equal(callUrl('+91 98765-43210'), 'tel:+919876543210');
  const list = [{ name: 'Asha Sharma', phone: '98765 43210' }, { name: 'Sharma Clinic' }, { name: 'Metro' }];
  assert.deepEqual(matching(list, 'sharma').map((c) => c.name), ['Sharma Clinic', 'Asha Sharma']);
  assert.deepEqual(matching(list, '987 65').map((c) => c.name), ['Asha Sharma']);
});
