const digitsOf = (phone) => String(phone || '').replace(/\D/g, '');

export const callUrl = (phone) => `tel:${String(phone).trim().startsWith('+') ? '+' : ''}${digitsOf(phone)}`;

/** The number as WhatsApp wants it, with the country. Ten digits alone are an Indian number. Null when that is not clear. */
export const whatsappNumber = (phone) => {
  const digits = digitsOf(phone);
  if (String(phone || '').trim().startsWith('+')) return digits;
  if (digits.startsWith('00')) return digits.slice(2);
  if (digits.length === 10) return `91${digits}`;
  if (digits.length === 11 && digits.startsWith('0')) return `91${digits.slice(1)}`;
  return digits.length === 12 && digits.startsWith('91') ? digits : null;
};
/** Without a clear number WhatsApp asks who it is for. */
export const whatsappUrl = (phone, text) => `https://wa.me/${whatsappNumber(phone) || ''}${text ? `?text=${encodeURIComponent(text)}` : ''}`;

export const mapUrl = (address) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`;

const keyOf = (name) => String(name || '').trim().replace(/\s+/g, ' ').toLowerCase();
/** Customers whose name or phone has these words, those that start with them first. */
export const matching = (customers, query) => {
  const q = keyOf(query);
  if (!q) return customers;
  const digits = digitsOf(q);
  return customers.filter((c) => keyOf(c.name).includes(q) || (digits.length > 2 && digitsOf(c.phone).includes(digits)))
    .sort((a, b) => keyOf(b.name).startsWith(q) - keyOf(a.name).startsWith(q));
};
export const sameName = (a, b) => keyOf(a) === keyOf(b);
