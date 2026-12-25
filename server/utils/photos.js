// Photos of the work on a task (docs/work-photos.md).
const { supabaseAdmin } = require('../config/supabase');
const { signMany } = require('./storage');

const MAX_PHOTOS = 5;
// A photo that arrives this soon after it was taken gets our server's time. Later, only the phone knows.
const FRESH_MS = 2 * 60 * 1000;
const MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;
const FIELDS = 'id, task_id, kind, path, taken_at, time_known, in_app, taken_by, created_at';

/** Photos of these tasks, oldest first, with signed URLs instead of paths: { taskId: [photo] }. */
const photosOf = async (taskIds) => {
  if (!taskIds.length) return {};
  const { data, error } = await supabaseAdmin.from('task_photos').select(FIELDS).in('task_id', taskIds).order('taken_at');
  if (error) throw error;
  const urls = await signMany(data.map((p) => p.path));
  const byTask = {};
  for (const { path, ...photo } of data) (byTask[photo.task_id] ||= []).push({ ...photo, url: urls[path] ?? null });
  return byTask;
};

/** When a photo was taken, from what the app sends with it: `inApp`, and `age` in milliseconds. */
const photoTime = (body, received) => {
  const inApp = body.inApp === 'true';
  const said = Number(body.age);
  const age = Number.isFinite(said) ? Math.min(Math.max(0, said), MAX_AGE_MS) : 0;
  return {
    taken_at: new Date(received - age).toISOString(),
    time_known: inApp && age <= FRESH_MS, // a chosen file can be of any age
    in_app: inApp,
  };
};

/** Ids of photos that a customer was shown. They stay as they are. */
const shownPhotos = async (taskId) => {
  const [receipts, days] = await Promise.all([
    supabaseAdmin.from('receipts').select('photo_ids').eq('task_id', taskId),
    supabaseAdmin.from('day_pages').select('work').contains('task_ids', [taskId]),
  ]);
  if (receipts.error || days.error) throw receipts.error || days.error;
  return new Set([...receipts.data.flatMap((r) => r.photo_ids), ...days.data.flatMap((d) => d.work.flatMap((w) => w.photos))]);
};

/** Photos from before the work was sent back do not show that it is right now. */
const isStale = (task, photo) => task.verification_status === 'REJECTED' && Boolean(task.submitted_at)
  && new Date(photo.created_at) <= new Date(task.submitted_at);

module.exports = { photoTime, isStale, MAX_PHOTOS, FIELDS, photosOf, shownPhotos };
