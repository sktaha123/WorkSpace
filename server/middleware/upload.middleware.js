const multer = require('multer');

const IMAGE = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
const DOCUMENT = [
  ...IMAGE,
  'application/pdf',
  'text/plain',
  'text/csv',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
];
const VOICE = ['audio/webm', 'audio/mp4', 'audio/ogg'];

// SVG and HTML are deliberately excluded: they can carry script and are
// served from the storage domain.
const make = (types, maxBytes, files = 1) => multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: maxBytes, files, fields: 30 },
  fileFilter: (req, file, cb) => (types.includes(file.mimetype)
    ? cb(null, true)
    : cb(Object.assign(new Error('Unsupported file type.'), { status: 415 }))),
});

module.exports = {
  avatarUpload: make(IMAGE, 2 * 1024 * 1024),
  logoUpload: make(IMAGE, 500 * 1024),
  proofUpload: make(IMAGE, 5 * 1024 * 1024),
  fileUpload: make(DOCUMENT, 10 * 1024 * 1024),
  // A file or a voice message, and for a photo the small preview the app made of it.
  chatUpload: make([...DOCUMENT, ...VOICE], 5 * 1024 * 1024, 2).fields([{ name: 'file', maxCount: 1 }, { name: 'preview', maxCount: 1 }]),
};
