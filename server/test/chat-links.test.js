const test = require('node:test');
const assert = require('node:assert');

const links = async (text) => (await import('../../client/src/utils/links.js')).splitLinks(text);
const hrefs = async (text) => (await links(text)).filter((p) => typeof p !== 'string').map((p) => p.href);

test('links, emails and phone numbers in a message can be opened', async () => {
  assert.deepEqual(await links('See https://a.com/x?y=1. Ok'), ['See ', { text: 'https://a.com/x?y=1', href: 'https://a.com/x?y=1' }, '. Ok']);
  assert.deepEqual(await hrefs('(www.a.com/b_(c))'), ['https://www.a.com/b_(c)']);
  assert.deepEqual(await hrefs('HTTPS://A.com and me@a.co.in'), ['HTTPS://A.com', 'mailto:me@a.co.in']);
  assert.deepEqual(await hrefs('98765 43210, +91 98765-43210 or 09876543210'), ['tel:9876543210', 'tel:+919876543210', 'tel:09876543210']);
});

test('other figures and unsafe addresses stay plain text', async () => {
  for (const text of ['2026-12-25 10:30', 'bill 123456789012', 'Rs 9876543210.50', '12/9876543210', 'javascript:alert(1)', 'data:text/html,x', 'https://', 'www.x', 'Come at 10']) {
    assert.deepEqual(await links(text), [text]);
  }
});
