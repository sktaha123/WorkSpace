const { supabaseAdmin } = require('../config/supabase');
const { isChatParticipant } = require('../utils/access');
const { escapeLike, isTime } = require('../utils/input');
const { hiddenMessages } = require('../utils/chats');
const { signMessageFiles } = require('../utils/storage');

const PAGE = 30;
const SHORTEST = 2;
const LONGEST = 80;
const MOST_WORDS = 6;

const read = async (query) => {
  const { data, error } = await query;
  if (error) throw error;
  return data;
};

/** What was typed, as separate words. A star would match anything in the database API, so it is left out. */
const wordsOf = (typed) => String(typed || '').slice(0, LONGEST).replace(/\*/g, ' ').split(/\s+/).filter(Boolean).slice(0, MOST_WORDS);

/** `word` anywhere in a column, as a value inside an or() filter: quoted, so nothing typed can end it. */
const anywhere = (word) => `"%${escapeLike(word).replace(/[\\"]/g, '\\$&')}%"`;

/**
 * The filter for a search: every word is in the text, in the name of the file, or in the name of who sent it. At least
 * one is in the text or the file name, so a person's name alone finds where they are mentioned, not all they wrote.
 */
const filterFor = (words, people) => {
  const inText = (word) => `content.ilike.${anywhere(word)},file_name.ilike.${anywhere(word)}`;
  const senders = (word) => people.filter((p) => String(p.name || '').toLowerCase().split(/\s+/).some((part) => part.startsWith(word.toLowerCase()))).map((p) => p.id);
  const each = words.map((word) => {
    const ids = senders(word);
    return `or(${inText(word)}${ids.length ? `,sender_id.in.(${ids.join(',')})` : ''})`;
  });
  return `and(${[...each, `or(${words.map(inText).join(',')})`].join(',')})`;
};

/**
 * Messages, photos and files with these words, newest first, from the conversations this person is in. `before` in the
 * answer: where the next page starts, or null when that was all.
 */
exports.searchMessages = async (req, res) => {
  const { q, before } = req.query;
  const words = wordsOf(q);
  if (words.join('').length < SHORTEST) return res.status(400).json({ success: false, message: `Type at least ${SHORTEST} letters.` });
  if (before !== undefined && !isTime(before)) return res.status(400).json({ success: false, message: 'Not a valid time.' });
  try {
    const [chats, members] = await Promise.all([
      read(supabaseAdmin.from('chats').select('id, type, initiator_user_id, recipient_user_id').eq('company_id', req.company.id)),
      read(supabaseAdmin.from('company_members').select('user_id').eq('company_id', req.company.id)),
    ]);
    const chatIds = chats.filter((c) => isChatParticipant(c, req.user.id)).map((c) => c.id);
    if (!chatIds.length) return res.status(200).json({ success: true, results: [], before: null });

    const [people, hidden] = await Promise.all([
      read(supabaseAdmin.from('profiles').select('id, name, avatar_url').in('id', members.map((m) => m.user_id))),
      hiddenMessages(req.user.id, chatIds),
    ]);
    let search = supabaseAdmin.from('messages').select('id, chat_id, sender_id, content, file_url, file_name, file_meta, created_at')
      .in('chat_id', chatIds).is('deleted_at', null).or(filterFor(words, people));
    if (before) search = search.lte('created_at', before);
    const found = await read(search.order('created_at', { ascending: false }).limit(PAGE));

    const byId = new Map(people.map((p) => [p.id, p]));
    const results = await signMessageFiles(found.filter((m) => !hidden.has(m.id))
      .map((m) => ({ ...m, sender: byId.get(m.sender_id) || { id: m.sender_id, name: 'Team member', avatar_url: null } })));
    res.status(200).json({ success: true, results, before: found.length === PAGE ? found.at(-1).created_at : null });
  } catch (error) {
    console.error('Search Messages Error:', error.message);
    res.status(500).json({ success: false, message: 'Could not search the messages.' });
  }
};
