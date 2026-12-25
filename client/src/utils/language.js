// The language of the worker's screens, chosen per phone (docs/languages.md). The English text is the key, so a text
// without a translation simply stays English. Changing the language starts the app again, so texts may be read once.
import hi from './hi';

const KEY = 'ws_language';
export const LANGUAGES = [{ value: 'en', label: 'English' }, { value: 'hi', label: 'हिन्दी' }];

const read = () => { try { return localStorage.getItem(KEY); } catch { return null; } };
export const language = read() === 'hi' ? 'hi' : 'en';
/** For dates and times. English follows the phone. */
export const locale = language === 'hi' ? 'hi-IN' : undefined;

/** False until someone has chosen, or said no to the offer. */
export const hasChosen = () => read() !== null;
export const keepEnglish = () => { try { localStorage.setItem(KEY, 'en'); } catch { /* private mode: asked again next time */ } };

export function setLanguage(next) {
  if (next === language) return;
  try { localStorage.setItem(KEY, next); } catch { return; }
  window.location.reload();
}

/** tr('{n} of {total} steps done', { n: 1, total: 3 }) */
export const tr = (text, values) => {
  const said = (language === 'hi' && hi[text]) || text;
  return values ? said.replace(/\{(\w+)\}/g, (all, name) => values[name] ?? all) : said;
};

// What the server says with a number in it.
const PATTERNS = [
  [/^Tick the other (\d+) steps first\.$/, 'Tick the other {n} steps first.'],
  [/^A task can have (\d+) photos\. Remove one first\.$/, 'A task can have {n} photos. Remove one first.'],
];
/** A sentence of the server in this language. */
export const trServer = (text) => {
  if (language === 'en' || typeof text !== 'string') return text;
  const found = PATTERNS.map(([pattern, key]) => [text.match(pattern), key]).find(([match]) => match);
  return found ? tr(found[1], { n: found[0][1] }) : tr(text);
};
