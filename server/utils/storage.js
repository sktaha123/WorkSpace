const { supabaseAdmin } = require('../config/supabase');
const { safeFileName } = require('./input');

// Private bucket for proofs, chat and task attachments. It has no
// storage.objects policies, so only this server (service_role) can read or
// write it. Clients only ever receive short-lived signed URLs.
const PRIVATE_BUCKET = 'worksphere-private';
const SIGNED_URL_SECONDS = 60 * 60;

const PROOF_FIELDS = ['verification_image_url', 'verification_note'];

// Values written before the private bucket existed are full public URLs.
// They are returned unchanged until they are migrated.
const isLegacyUrl = (value) => typeof value === 'string' && /^https?:\/\//i.test(value);

/** `kind/companyId/ownerId/<timestamp>_<safe name>`. The company is part of the path. */
const privatePath = (kind, companyId, ownerId, originalName) =>
  `${kind}/${companyId}/${ownerId}/${Date.now()}_${safeFileName(originalName)}`;

const uploadPrivate = async (path, buffer, contentType) => {
  const { error } = await supabaseAdmin.storage
    .from(PRIVATE_BUCKET)
    .upload(path, buffer, { contentType, upsert: false });
  if (error) throw error;
  return path;
};

/** Deletes stored files. Public URLs from before the private bucket are left alone. */
const removePrivate = async (paths) => {
  const stored = paths.filter((path) => path && !isLegacyUrl(path));
  if (!stored.length) return;
  const { error } = await supabaseAdmin.storage.from(PRIVATE_BUCKET).remove(stored);
  if (error) throw error;
};

/** Signed URL for a stored path (or a legacy URL passed through). Null if it cannot be signed. */
const signPath = async (value) => {
  if (!value) return null;
  if (isLegacyUrl(value)) return value;
  const { data, error } = await supabaseAdmin.storage
    .from(PRIVATE_BUCKET)
    .createSignedUrl(value, SIGNED_URL_SECONDS);
  if (error) {
    console.error('Sign URL error:', error.message);
    return null;
  }
  return data.signedUrl;
};

// Signed URLs handed out lately. Giving out the same one again lets a phone use the picture it already downloaded.
// Whatever is handed out stays valid for at least half of SIGNED_URL_SECONDS.
const signed = new Map();
const REUSE_MS = (SIGNED_URL_SECONDS * 1000) / 2;
const MAX_SIGNED = 5000;

/** Batch version. Returns an object { path: url|null } for the given values. */
const signMany = async (values) => {
  const unique = [...new Set(values.filter(Boolean))];
  const out = {};
  const stored = [];
  for (const value of unique) {
    if (isLegacyUrl(value)) out[value] = value;
    else if (signed.get(value)?.until > Date.now()) out[value] = signed.get(value).url;
    else stored.push(value);
  }
  if (stored.length) {
    const { data, error } = await supabaseAdmin.storage
      .from(PRIVATE_BUCKET)
      .createSignedUrls(stored, SIGNED_URL_SECONDS);
    if (error) console.error('Sign URLs error:', error.message);
    if (signed.size > MAX_SIGNED) signed.clear();
    for (const item of data || []) {
      out[item.path] = item.error ? null : item.signedUrl;
      if (out[item.path]) signed.set(item.path, { url: item.signedUrl, until: Date.now() + REUSE_MS });
    }
  }
  return out;
};

/** Replace stored paths on a list of task rows with signed URLs. */
const signTaskProofs = async (tasks) => {
  const map = await signMany(tasks.map((t) => t.verification_image_url));
  return tasks.map((t) => (t.verification_image_url
    ? { ...t, verification_image_url: map[t.verification_image_url] ?? null }
    : t));
};

/** Messages: replace the stored paths of the file and its preview with signed URLs. */
const signMessageFiles = async (messages) => {
  const map = await signMany(messages.flatMap((m) => [m.file_url, m.file_meta?.preview]));
  return messages.map((m) => (m.file_url ? {
    ...m,
    file_url: map[m.file_url] ?? null,
    ...(m.file_meta?.preview && { file_meta: { ...m.file_meta, preview: map[m.file_meta.preview] ?? null } }),
  } : m));
};

/** Never broadcast proof material, or what someone wrote about being stuck, to a whole company room. */
const stripProof = (task) => {
  const copy = { ...task };
  for (const key of [...PROOF_FIELDS, 'stuck_note', 'details']) delete copy[key];
  return copy;
};

module.exports = {
  PRIVATE_BUCKET,
  SIGNED_URL_SECONDS,
  PROOF_FIELDS,
  isLegacyUrl,
  privatePath,
  uploadPrivate,
  removePrivate,
  signPath,
  signMany,
  signTaskProofs,
  signMessageFiles,
  stripProof,
};
