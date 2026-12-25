// Addresses, email addresses and phone numbers inside a text.
const FOUND = /(https?:\/\/[^\s<>]+|www\.[^\s<>]+\.[^\s<>]+)|([\p{L}\p{N}._%+-]+@[\p{L}\p{N}-]+(?:\.[\p{L}\p{N}-]+)+)|((?<![\p{L}\p{N}.,/-])\+?\d[\d ()-]{8,17}\d(?![\p{L}\p{N}/]|[.,]\d))/giu;

/** Without the punctuation of the sentence around it. A closing bracket stays when it was opened inside. */
const trimmed = (address) => {
  let end = address.replace(/[.,!?;:'"…]+$/u, '');
  while (end.endsWith(')') && end.split(')').length > end.split('(').length) end = end.slice(0, -1).replace(/[.,!?;:'"…]+$/u, '');
  return end;
};

/** The number to call, or null for other figures such as dates, amounts and bill numbers. */
const phoneOf = (text) => {
  const digits = text.replace(/\D/g, '');
  if (text.startsWith('+')) return digits.length >= 10 && digits.length <= 15 ? `+${digits}` : null;
  return /^0?[6-9]\d{9}$/.test(digits) || /^91[6-9]\d{9}$/.test(digits) ? (digits.length === 12 ? `+${digits}` : digits) : null;
};

/** The text in pieces: strings, and { text, href } for what can be opened, written to or called. */
export const splitLinks = (text) => {
  const pieces = [];
  let from = 0;
  const add = (at, words, href) => {
    if (at > from) pieces.push(text.slice(from, at));
    pieces.push({ text: words, href });
    from = at + words.length;
  };
  for (const match of text.matchAll(FOUND)) {
    const [whole, address, email, phone] = match;
    if (address) {
      const words = trimmed(address);
      const href = /^www\./i.test(words) ? `https://${words}` : words;
      if (URL.canParse(href)) add(match.index, words, href);
    } else if (email) add(match.index, whole, `mailto:${whole}`);
    else if (phone && phoneOf(phone)) add(match.index, whole, `tel:${phoneOf(phone)}`);
  }
  if (from < text.length) pieces.push(text.slice(from));
  return pieces;
};
