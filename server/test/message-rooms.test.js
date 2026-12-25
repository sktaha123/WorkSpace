const test = require('node:test');
const assert = require('node:assert');

process.env.SUPABASE_URL ||= 'http://localhost';
process.env.SUPABASE_SERVICE_ROLE_KEY ||= 'test-key';
process.env.SUPABASE_ANON_KEY ||= 'test-key';
const { messageRooms } = require('../src/socket');
const { isChatParticipant } = require('../utils/access');

test('a direct message reaches only its two people', () => {
  const rooms = messageRooms({ id: 'c1', company_id: 'co', type: 'DIRECT', initiator_user_id: 'a', recipient_user_id: 'b' });
  assert.deepStrictEqual(rooms, ['chat_c1', 'user_a', 'user_b']);
});

test('a group reaches only those in it, and nobody when they were not read', () => {
  const group = { id: 'c3', company_id: 'co', type: 'GROUP' };
  assert.deepStrictEqual(messageRooms({ ...group, chat_members: [{ user_id: 'a' }, { user_id: 'b' }] }), ['chat_c3', 'user_a', 'user_b']);
  assert.deepStrictEqual(messageRooms(group), ['chat_c3']);
  assert.equal(isChatParticipant(group, 'a'), false);
});

test('a channel reaches the company', () => {
  const rooms = messageRooms({ id: 'c2', company_id: 'co', type: 'COMPANY' });
  assert.deepStrictEqual(rooms, ['chat_c2', 'company_co']);
});
