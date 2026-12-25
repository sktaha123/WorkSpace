// Photos are made smaller on the phone before they are sent: a 10 MB picture becomes about 300 KB and still looks
// the same on a screen. Redrawing also drops what the camera wrote into the file, such as where it was taken.
const PIXELS = 2_000_000; // 1600 x 1250
const SHORT_SIDE = 720; // keeps long screenshots readable
const TARGET = 450 * 1024;
const QUALITIES = [0.82, 0.72, 0.6];
const SMALL_ENOUGH = 300 * 1024;
/** Photos of finished work: enough to see the detail, about 150 KB, because a company collects many. */
export const WORK_PIXELS = 1_230_000; // 1280 x 960
const PREVIEW_PIXELS = 480 * 360;

export class PhotoError extends Error {}

const decode = async (file) => {
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode(); // turned the right way up, as the camera asked
    return image;
  } catch {
    throw new PhotoError('This picture cannot be opened. Try a JPG or PNG.');
  } finally {
    URL.revokeObjectURL(url);
  }
};

const draw = (image, pixels, shortSide = 0) => {
  const w = image.naturalWidth || image.videoWidth;
  const h = image.naturalHeight || image.videoHeight;
  const scale = Math.min(1, Math.max(Math.sqrt(pixels / (w * h)), shortSide / Math.min(w, h)));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(w * scale));
  canvas.height = Math.max(1, Math.round(h * scale));
  const context = canvas.getContext('2d');
  context.fillStyle = '#fff'; // JPEG has no see-through parts
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.imageSmoothingQuality = 'high';
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  return canvas;
};

const toJpeg = async (canvas, quality, name) => {
  const blob = await new Promise((resolve) => { canvas.toBlob(resolve, 'image/jpeg', quality); });
  if (!blob) throw new PhotoError('This picture is too large for this phone. Try a smaller one.');
  return new File([blob], name, { type: 'image/jpeg' });
};

/** { file, width, height }: the picture, smaller when it was big. `pixels` limits width times height. */
export const shrinkPhoto = async (file, pixels = PIXELS) => {
  const image = await decode(file);
  const { naturalWidth: width, naturalHeight: height } = image;
  // Redrawing would stop a GIF from moving, and blur the text of a small screenshot.
  const keep = file.type === 'image/gif' || (['image/png', 'image/webp'].includes(file.type) && file.size <= SMALL_ENOUGH && width * height <= pixels);
  if (keep) return { image, file, width, height };

  const canvas = draw(image, pixels, pixels === PIXELS ? SHORT_SIDE : 0);
  let small;
  for (const quality of QUALITIES) {
    small = await toJpeg(canvas, quality, 'Photo.jpg');
    if (small.size <= TARGET) break;
  }
  return { image, file: small, width: canvas.width, height: canvas.height };
};

/** What the camera shows right now, as a photo. */
export const frameToPhoto = (video) => {
  if (!video?.videoWidth) throw new PhotoError('The camera is not ready yet.');
  return toJpeg(draw(video, WORK_PIXELS), 0.78, 'Photo.jpg');
};

/** For chat: the photo, and a small preview of it so that a conversation loads fast. */
export const photoWithPreview = async (original) => {
  const { image, file, width, height } = await shrinkPhoto(original);
  const preview = await toJpeg(draw(image, PREVIEW_PIXELS), 0.7, 'preview.jpg');
  return { file, width, height, preview: preview.size < file.size ? preview : null };
};
