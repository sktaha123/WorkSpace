import { splitMentions } from './mentions';

export const TITLE_MAX = 120;

const upperFirst = (text) => text.replace(/^\p{Ll}/u, (letter) => letter.toUpperCase());

/** The first sentence, or as many whole words as fit. */
const shorten = (line) => {
  const [sentence] = line.match(/^.+?[.!?।](?=\s)/u) || [line];
  if (sentence.length <= TITLE_MAX) return sentence;
  const cut = line.slice(0, TITLE_MAX - 1);
  return `${cut.slice(0, Math.max(cut.lastIndexOf(' '), TITLE_MAX / 2)).trimEnd()}…`;
};

/**
 * What a message says as a task, to be corrected by whoever makes it: { title, description, assignedTo }. The one person
 * it mentions is who does it, and their name leaves the text. A long message is kept whole in the description.
 */
export const taskFromMessage = (message, people) => {
  const mentions = message.mentions || [];
  const known = mentions.filter((m) => people.some((p) => p.user_id === m.id));
  const one = known.length === 1 ? known[0] : null;
  const text = splitMentions(message.content || '', mentions.map((m) => m.name))
    .map((piece) => (typeof piece === 'string' ? piece : piece.name === one?.name ? '' : piece.name)).join('')
    .replace(/^[\s,:-]+/, '').replace(/[ \t]{2,}/g, ' ').replace(/ ([,.!?])/g, '$1').trim();
  const line = text.replace(/\s+/g, ' ');
  const long = line.length > TITLE_MAX;
  return { title: upperFirst(long ? shorten(line) : line), description: long ? text : '', assignedTo: one?.id || '' };
};
