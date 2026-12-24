const escape = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** A text in pieces: plain strings, and { name } for every "@name" of one of `names`. The server reads it the same way (server/utils/mentions.js). */
export const splitMentions = (text, names) => {
  if (!names.length || !text.includes('@')) return [text];
  // The longest first: "@Sam Carter" is not Sam.
  const any = [...new Set(names)].sort((a, b) => b.length - a.length).map(escape).join('|');
  const pieces = [];
  let end = 0;
  for (const m of text.matchAll(new RegExp(`(^|[^\\p{L}\\p{N}_])@(${any})(?![\\p{L}\\p{N}_])`, 'gu'))) {
    const start = m.index + m[1].length;
    if (start > end) pieces.push(text.slice(end, start));
    pieces.push({ name: m[2] });
    end = m.index + m[0].length;
  }
  if (end < text.length) pieces.push(text.slice(end));
  return pieces;
};

/** Who a text mentions: [{ id, name }]. `picked`: ids chosen from the list, which settle it when two people share a name. */
export const mentionsIn = (text, people, picked) => {
  const written = new Set(splitMentions(text, people.map((p) => p.name)).map((piece) => piece.name).filter(Boolean));
  return [...written].flatMap((name) => {
    const same = people.filter((p) => p.name === name);
    const chosen = same.filter((p) => picked.has(p.id));
    return chosen.length ? chosen : same;
  }).map(({ id, name }) => ({ id, name }));
};

/** What is being typed after an "@" right before the cursor: { start, query }, or null. */
export const mentionAt = (text, caret) => {
  const m = text.slice(0, caret).match(/(?:^|[^\p{L}\p{N}_])@([^@\n]{0,40})$/u);
  return m && { start: caret - m[1].length - 1, query: m[1] };
};

/** People whose name, one of its words or username begins with what was typed. */
export const matching = (people, query) => {
  const q = query.toLowerCase();
  return people.filter((p) => {
    const name = p.name.toLowerCase();
    return name.startsWith(q) || name.split(/\s+/).some((word) => word.startsWith(q)) || p.username?.toLowerCase().startsWith(q);
  });
};

export const isMentioned = (message, userId) => Boolean(message.mentions?.some((m) => m.id === userId));

// Ids that tie the message field to the list above it, for screen readers.
export const MENTION_LIST = 'mention-list';
export const mentionOption = (person) => `mention-${person.id}`;
