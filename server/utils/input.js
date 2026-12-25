const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const isUuid = (v) => typeof v === 'string' && UUID_RE.test(v);

// Escape LIKE wildcards for an exact, case-insensitive match.
// PostgREST also treats '*' as a wildcard in like/ilike, and it cannot be
// escaped, so callers must reject input containing it (see hasStar).
const escapeLike = (v) => String(v).replace(/[\\%_]/g, '\\$&');
const hasStar = (v) => String(v).includes('*');

// For values interpolated into PostgREST .or() strings: drop every
// character with filter-syntax or wildcard meaning.
const toSearchTerm = (v) =>
  String(v || '')
    .trim()
    .slice(0, 64)
    .replace(/[^\p{L}\p{N} @._-]/gu, '')
    .replace(/_/g, '\\_');

const isHttpsUrl = (v) => {
  try {
    return new URL(v).protocol === 'https:';
  } catch {
    return false;
  }
};

// Storage object names must not carry user-controlled path characters.
const safeFileName = (name) =>
  String(name || 'file').replace(/[^a-zA-Z0-9._-]/g, '_').slice(-100);

/** True for a real calendar day written as YYYY-MM-DD. */
const isDay = (v) => {
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const date = new Date(`${v}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(v);
};

const TIME_RE = /^\d{4}-\d{2}-\d{2}T[\d:.]+(Z|[+-]\d{2}:\d{2})$/;
/** True for a moment as the database writes it. */
const isTime = (v) => typeof v === 'string' && TIME_RE.test(v) && !Number.isNaN(Date.parse(v));

/** What someone typed, trimmed and cut to `most` letters. Null when it is not text or empty. */
const words = (v, most) => (typeof v === 'string' ? v.trim().slice(0, most) || null : null);

module.exports = { words, isUuid, isDay, isTime, escapeLike, hasStar, toSearchTerm, isHttpsUrl, safeFileName };
