const TYPES = {
  pdf: 'application/pdf',
  txt: 'text/plain',
  csv: 'text/csv',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
};
export const MAX_FILE_MB = 5;
const ACCEPT = ['image/*', ...Object.keys(TYPES).map((ext) => `.${ext}`)].join(',');

/** The type of a document that can be sent, or null. Phones and Windows often leave it out or name it differently. */
export const documentType = (name) => TYPES[name.split('.').pop().toLowerCase()] || null;

export const fileSize = (bytes) => {
  if (bytes < 1024 * 1024) return `${Math.max(bytes ? 1 : 0, Math.round(bytes / 1024))} KB`;
  const mb = bytes / (1024 * 1024);
  return `${mb < 10 ? Number(mb.toFixed(1)) : Math.round(mb)} MB`;
};

// Not on the page, so it is held here until the person has chosen.
let input = null;
/** Opens the phone's own picker. */
export const chooseFiles = (onChosen) => {
  input = document.createElement('input');
  input.type = 'file';
  input.multiple = true;
  input.accept = ACCEPT;
  input.onchange = () => { onChosen([...input.files]); input = null; };
  input.click();
};
