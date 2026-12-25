// Photos of the work on a task: taken in the app, before and after (docs/work-photos.md).
const { supabaseAdmin } = require('../config/supabase');
const { requireTask } = require('../utils/access');
const { isUuid } = require('../utils/input');
const { privatePath, signPath } = require('../utils/storage');
const { storeFiles, dropFiles, answerRefusal } = require('../utils/company-files');
const { MAX_PHOTOS, FIELDS, photosOf, shownPhotos, isStale } = require('../utils/photos');

const KINDS = ['BEFORE', 'AFTER'];
const OPEN = ['TODO', 'IN_PROGRESS'];
// A photo that arrives this soon after it was taken gets our server's time. Later, only the phone knows.
const FRESH_MS = 2 * 60 * 1000;
const MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

const failed = (res, what, message, error) => {
  console.error(`${what} error:`, error.message);
  res.status(500).json({ success: false, message });
};

const openTask = async (req, res) => {
  const task = await requireTask(req, res, req.params.taskId);
  if (!task || OPEN.includes(task.status)) return task;
  res.status(409).json({ success: false, message: task.status === 'REVIEW' ? 'This is already with your manager.' : 'This task is already done.' });
  return null;
};

// GET /tasks/:taskId/photos
exports.getPhotos = async (req, res) => {
  try {
    const task = await requireTask(req, res, req.params.taskId);
    if (!task) return;
    const [photos, shown] = await Promise.all([photosOf([task.id]), shownPhotos(task.id)]);
    res.status(200).json({ success: true, photos: (photos[task.id] || []).map((p) => ({ ...p, shown: shown.has(p.id), stale: isStale(task, p) })), max: MAX_PHOTOS });
  } catch (error) {
    failed(res, 'Get photos', 'Could not load the photos.', error);
  }
};

// POST /tasks/:taskId/photos   file, kind, inApp, age (milliseconds since it was taken)
exports.addPhoto = async (req, res) => {
  try {
    const received = Date.now();
    if (!req.file) return res.status(400).json({ success: false, message: 'The photo is missing.' });
    const kind = req.body.kind || 'AFTER';
    if (!KINDS.includes(kind)) return res.status(400).json({ success: false, message: 'Choose Before or After.' });
    const task = await openTask(req, res);
    if (!task) return;

    const [{ data: have, error: readError }, shown] = await Promise.all([
      supabaseAdmin.from('task_photos').select('id').eq('task_id', task.id), shownPhotos(task.id)]);
    if (readError) throw readError;
    if (have.filter((p) => !shown.has(p.id)).length >= MAX_PHOTOS) {
      return res.status(409).json({ success: false, message: `A task can have ${MAX_PHOTOS} photos. Remove one first.` });
    }

    const inApp = req.body.inApp === 'true';
    const said = Number(req.body.age);
    const age = Number.isFinite(said) ? Math.min(Math.max(0, said), MAX_AGE_MS) : 0;
    const path = privatePath('proof', req.company.id, task.id, req.file.originalname);
    await storeFiles(req.company, [{ path, buffer: req.file.buffer, type: req.file.mimetype }]);
    const { data: photo, error } = await supabaseAdmin.from('task_photos').insert({
      company_id: req.company.id,
      task_id: task.id,
      kind,
      path,
      taken_at: new Date(received - age).toISOString(),
      time_known: inApp && age <= FRESH_MS, // a chosen file can be of any age
      in_app: inApp,
      taken_by: req.user.id,
    }).select(FIELDS).single();
    if (error) {
      await dropFiles([path]);
      throw error;
    }
    const { path: _path, ...rest } = photo;
    res.status(201).json({ success: true, photo: { ...rest, url: await signPath(path) } });
  } catch (error) {
    if (answerRefusal(res, error)) return;
    failed(res, 'Add photo', 'Could not save the photo. Please try again.', error);
  }
};

// DELETE /tasks/:taskId/photos/:photoId   Your own, until the work is sent.
exports.removePhoto = async (req, res) => {
  try {
    const task = await openTask(req, res);
    if (!task) return;
    const { photoId } = req.params;
    if ((await shownPhotos(task.id)).has(photoId)) {
      return res.status(409).json({ success: false, message: 'A customer has seen this photo, so it stays.' });
    }
    const { data: gone, error } = isUuid(photoId)
      ? await supabaseAdmin.from('task_photos').delete().eq('id', photoId).eq('task_id', task.id).eq('taken_by', req.user.id).select('path')
      : { data: [] };
    if (error) throw error;
    if (!gone.length) return res.status(404).json({ success: false, message: 'Photo not found.' });
    await dropFiles(gone.map((p) => p.path));
    res.status(200).json({ success: true, message: 'Photo removed.' });
  } catch (error) {
    failed(res, 'Remove photo', 'Could not remove the photo. Please try again.', error);
  }
};
