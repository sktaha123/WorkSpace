const { supabaseAdmin } = require('../config/supabase');
const { isUuid } = require('./input');
const { chatMemberIds } = require('./access');

const MAX = 100;

const escape = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Which of `names` the text mentions as "@name". The app reads a text the same way (client/src/utils/mentions.js). */
const mentionedNames = (content, names) => {
  if (!names.length) return new Set();
  // The longest first: "@Sam Carter" is not Sam.
  const any = [...new Set(names)].sort((a, b) => b.length - a.length).map(escape).join('|');
  const pattern = new RegExp(`(^|[^\\p{L}\\p{N}_])@(${any})(?![\\p{L}\\p{N}_])`, 'gu');
  return new Set([...content.matchAll(pattern)].map((m) => m[2]));
};

/**
 * The mentions to store with a message, or null. `ids`: who the app says is mentioned, as a comma-separated text. Only
 * active members of the company count, only in a channel or a group they are in, never the sender, and only when their name is in the text.
 */
const readMentions = async (chat, senderId, content, ids) => {
  if (chat.type === 'DIRECT' || typeof ids !== 'string' || !content.includes('@')) return null;
  const inside = chatMemberIds(chat);
  const wanted = [...new Set(ids.toLowerCase().split(','))].filter((id) => isUuid(id) && id !== senderId && (!inside || inside.includes(id))).slice(0, MAX);
  if (!wanted.length) return null;
  const { data: members, error } = await supabaseAdmin
    .from('company_members').select('user_id').eq('company_id', chat.company_id).eq('status', 'ACTIVE').in('user_id', wanted);
  if (error) throw error;
  if (!members.length) return null;
  const { data: people, error: peopleError } = await supabaseAdmin
    .from('profiles').select('id, name').in('id', members.map((m) => m.user_id));
  if (peopleError) throw peopleError;
  const named = people.filter((p) => p.name?.trim()).map((p) => ({ id: p.id, name: p.name.trim() }));
  const written = mentionedNames(content, named.map((p) => p.name));
  const mentions = named.filter((p) => written.has(p.name));
  return mentions.length ? mentions : null;
};

const isMentioned = (message, userId) => Boolean(message.mentions?.some((m) => m.id === userId));

module.exports = { mentionedNames, readMentions, isMentioned };
