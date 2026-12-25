const LEAD = 48; // how much of the text is shown before the first word that was found
const LENGTH = 160;

/** What was typed, as separate words. */
export const wordsOf = (typed) => typed.trim().split(/\s+/).filter(Boolean);

/** `text` cut into pieces, in order: [{ text, hit }], where `hit` is one of the words. */
export const pieces = (text, words) => {
  if (!words.length) return [{ text, hit: false }];
  const any = new RegExp(`(${[...words].sort((a, b) => b.length - a.length).map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})`, 'gi');
  return text.split(any).map((part, i) => ({ text: part, hit: i % 2 === 1 })).filter((p) => p.text);
};

/** The part of a long message around the first word that was found, on one line. */
export const excerpt = (text, words) => {
  const line = text.replace(/\s+/g, ' ').trim();
  const before = pieces(line, words);
  const at = before.findIndex((p) => p.hit) > 0 ? before[0].text.length : 0;
  if (at <= LEAD) return line.slice(0, LENGTH);
  const start = line.indexOf(' ', at - LEAD);
  return `…${line.slice(start > 0 && start < at ? start + 1 : at - LEAD, at + LENGTH)}`;
};
