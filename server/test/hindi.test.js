// The Hindi texts of the client (docs/languages.md): each one is Hindi and keeps the places for names and numbers.
const test = require('node:test');
const assert = require('node:assert/strict');

test('every Hindi text is Hindi and keeps its placeholders', async () => {
  const { default: hi } = await import('../../client/src/utils/hi.js');
  const places = (text) => [...text.matchAll(/\{\w+\}/g)].map((m) => m[0]).sort();
  for (const [english, hindi] of Object.entries(hi)) {
    assert.match(hindi, /[\u0900-\u097F]/, english);
    assert.deepEqual(places(hindi), places(english), english);
  }
});
