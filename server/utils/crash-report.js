const crypto = require('crypto');

const text = (value, most) => (typeof value === 'string' ? value.slice(0, most) : '');

/**
 * Takes everything out that could be about a person or their work. Browsers put pieces of text in quotes into some
 * messages ("Unexpected token … in "Hello Ravi""), so quoted text goes, except a plain name from the code: 'map'.
 */
const clean = (message) => message
  .replace(/https?:\/\/\S+/g, '[address]')
  .replace(/\S+@\S+/g, '[email]')
  .replace(/(["'`“‘])(?:(?!["'`”’]).)*(["'`”’]|$)/g, (part) => (/^['`]([a-z][A-Za-z0-9_$.]{0,40})['`]$/.test(part) ? part : '[text]'))
  .replace(/\d{4,}/g, '[number]')
  .replace(/\s+/g, ' ').trim().slice(0, 300);

/** Only the places in our own files: Tasks-Ab12.js:1:2345 */
const framesOf = (stack) => [...stack.matchAll(/([\w.-]+\.(?:js|jsx)):(\d{1,7}):(\d{1,7})/g)].slice(0, 12).map(([, file, line, column]) => `${file.slice(0, 60)}:${line}:${column}`);

/** /projects/3f2a… → /projects. What follows can be an id, a username or the key of a private link. */
const pageOf = (path) => `/${(path.match(/^\/([a-z-]{1,40})(?:\/|$)/) || [])[1] || ''}`;

const deviceOf = (agent) => {
  const system = [['iPhone', /iPhone|iPad/], ['Android', /Android/], ['Windows', /Windows/], ['Mac', /Macintosh/], ['Linux', /Linux/]].find(([, test]) => test.test(agent))?.[0] || 'Other';
  const browser = [['Samsung Internet', /SamsungBrowser/], ['Edge', /Edg\//], ['Opera', /OPR\//], ['Firefox', /Firefox|FxiOS/], ['Chrome', /Chrome|CriOS/], ['Safari', /Safari/]].find(([, test]) => test.test(agent))?.[0] || 'Other';
  return `${system}, ${browser}`;
};

/** A report to keep, or null when it is not about our code. */
const readReport = (body, agent) => {
  const message = clean(text(body?.message, 1000));
  const frames = framesOf(text(body?.stack, 8000));
  if (!message || !frames.length) return null;
  const page = pageOf(text(body?.page, 200));
  // Builds change the letters after the name, and the positions, so neither tells two problems apart.
  const place = frames[0].replace(/(-[\w-]{8})?\.jsx?:.*/, '');
  const key = crypto.createHash('sha256').update([message, page, place].join('\n')).digest('hex');
  return { p_key: key, p_page: page, p_message: message, p_frames: frames.join('\n'), p_device: deviceOf(text(agent, 400)) };
};

module.exports = { readReport };
