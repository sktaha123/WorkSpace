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

module.exports = { isUuid, escapeLike, hasStar, toSearchTerm, isHttpsUrl, safeFileName };
