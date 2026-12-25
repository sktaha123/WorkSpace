// Photos of the work on a task (docs/work-photos.md).
const { supabaseAdmin } = require('../config/supabase');
const { signMany } = require('./storage');

const MAX_PHOTOS = 5;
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

/** Ids of photos that a customer was shown. They stay as they are. */
const shownPhotos = async (taskId) => {
  const { data, error } = await supabaseAdmin.from('receipts').select('photo_ids').eq('task_id', taskId);
  if (error) throw error;
  return new Set(data.flatMap((r) => r.photo_ids));
};

/** Photos from before the work was sent back do not show that it is right now. */
const isStale = (task, photo) => task.verification_status === 'REJECTED' && Boolean(task.submitted_at)
  && new Date(photo.created_at) <= new Date(task.submitted_at);

module.exports = { isStale, MAX_PHOTOS, FIELDS, photosOf, shownPhotos };
