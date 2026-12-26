// Reads a measure out of a goal's name, so "Earn $10000 this month" already offers 0 to 10000 $. A suggestion only.

const MANY = { k: 1e3, thousand: 1e3, lakh: 1e5, lac: 1e5, lakhs: 1e5, crore: 1e7, crores: 1e7, cr: 1e7, million: 1e6 };
const MONEY = { rs: '₹', inr: '₹', rupees: '₹', usd: '$', dollars: '$', eur: '€', euros: '€', gbp: '£', pounds: '£' };
const NUMBER = /(?<![\w.,/-])(?:([$₹€£]|rs\.?|inr|usd|eur|gbp)\s*)?(\d[\d,]*(?:\.\d+)?)\s*(%|[a-z]+)?/gi;
// Numbers that say when, not how much.
const WHEN = /^(days?|weeks?|months?|years?|hours?|minutes?|st|nd|rd|th|am|pm|jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec|january|february|march|april|june|july|august|september|october|november|december)$/i;

const NOT_A_UNIT = /^(this|that|the|a|an|in|by|per|of|to|for|from|at|on|with|and|or|more|new|next|before|until|every|each|within|our|my|extra|x)$/i;

/** { type: 'NUMERIC' | 'PERCENT', target, unit } or null when the name holds no amount. */
export function measureFrom(name = '') {
  for (const [, sign, digits, word = ''] of name.matchAll(NUMBER)) {
    const amount = Number(digits.replaceAll(',', ''));
    if (!amount || WHEN.test(word)) continue;
    const money = sign && (MONEY[sign.toLowerCase().replace('.', '')] || sign);
    const next = word.toLowerCase();
    if (next === '%' || next === 'percent') { if (amount <= 100) return { type: 'PERCENT', target: amount, unit: '' }; continue; }
    if (!money && !word && /^(19|20)\d\d$/.test(digits)) continue; // a year
    const target = amount * (MANY[next] || 1);
    return { type: 'NUMERIC', target, unit: money || MONEY[next] || (MANY[next] || NOT_A_UNIT.test(next) ? '' : next.slice(0, 20)) };
  }
  return null;
}
