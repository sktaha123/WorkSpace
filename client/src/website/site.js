// What moves on the website: the strands behind the first screen, the job you can approve, and the clock of the day.
// Everything can be read and used without this file, except approving the job.
const $ = (selector) => document.querySelector(selector);
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const clamp = (n, low = 0, high = 1) => Math.min(high, Math.max(low, n));

/* The strands. They run through the middle of each part of the job: across the screen where the parts stand side by
   side, down it where they are stacked. Between you and the customer they hang loose until you approve. */
const hero = $('.hero');
const canvas = hero.querySelector('canvas');
const pen = canvas.getContext('2d');
const job = $('.job');
const COLORS = ['#e8877f', '#f0b3a6', '#d9583f', '#c0404f'];
const LINES = innerWidth < 1024 ? 16 : 26;
let size = { w: 0, h: 0 };
let knots = [];
let down = false;
let slack = 1;      // 1 loose, 0 tight
let wanted = 1;
let pulse = null;   // { from, to, start in ms }: light that runs along the strands
let pull = 0;       // how far the pointer moves them
let hand = null;

const measure = () => {
  const box = hero.getBoundingClientRect();
  const ratio = Math.min(devicePixelRatio || 1, 2);
  size = { w: box.width, h: box.height };
  canvas.width = Math.round(size.w * ratio);
  canvas.height = Math.round(size.h * ratio);
  pen.setTransform(ratio, 0, 0, ratio, 0, 0);
  down = innerWidth < 1024;
  const middle = (el) => { const b = el.getBoundingClientRect(); return { x: b.left - box.left + b.width / 2, y: b.top - box.top + b.height / 2 }; };
  const parts = (down ? ['.card', '.phone'] : ['.prints', '.card', '.phone']).map((name) => middle(hero.querySelector(name)));
  const along = parts.map(({ x, y }) => (down ? { at: y, off: x } : { at: x, off: y }));
  const length = down ? size.h : size.w;
  // Stacked, they come in from the right, under the words and above the first part.
  const start = down ? { at: hero.querySelector('.card').getBoundingClientRect().top - box.top - 70, off: size.w + 40, wide: 30 } : { at: -80, off: along[0].off + 130, wide: 110 };
  knots = [start,
    ...(down ? [{ at: start.at + 90, off: size.w / 2, wide: 24 }] : []),
    ...along.map((k) => ({ ...k, wide: 14 })),
    { at: length + 80, off: along.at(-1).off - (down ? 120 : 150), wide: down ? 60 : 110 }];
};

const ease = (t) => t * t * (3 - 2 * t);
const point = (at, line, time) => {
  let k = 0;
  while (k < knots.length - 2 && at > knots[k + 1].at) k += 1;
  const a = knots[k];
  const b = knots[k + 1];
  const t = clamp((at - a.at) / (b.at - a.at));
  const arch = Math.sin(t * Math.PI);
  const loose = k === knots.length - 3 ? slack : 0.35;
  const u = line / (LINES - 1) - 0.5;
  const twist = Math.cos(t * Math.PI * 2 + line * 0.02 + k);
  const wide = a.wide + (b.wide - a.wide) * ease(t) + arch * (24 + 110 * loose);
  let off = a.off + (b.off - a.off) * ease(t) + u * wide * (0.45 + 0.55 * twist) + arch * loose * (down ? 26 : 70) * Math.sin(t * 5 + line * 0.09 + time * 0.5);
  off += Math.sin(time * 0.7 + line * 0.7 + at * 0.006) * (2 + 4 * loose) * (0.3 + arch);
  if (hand) off += pull * Math.exp(-((at - hand.at) ** 2) / 16000) * Math.exp(-((off - hand.off) ** 2) / 18000);
  return off;
};

const trace = (line, time) => {
  const from = down ? knots[0].at : -20;
  const to = (down ? size.h : size.w) + 20;
  pen.beginPath();
  for (let at = from; at <= to; at += 14) {
    const off = point(at, line, time);
    if (down) pen.lineTo(off, at); else pen.lineTo(at, off);
  }
};

const draw = (time) => {
  pen.clearRect(0, 0, size.w, size.h);
  pen.lineWidth = 1.25;
  for (let line = 0; line < LINES; line += 1) {
    trace(line, time);
    pen.globalAlpha = 0.45 + 0.5 * Math.abs(Math.sin(line * 2.4));
    pen.strokeStyle = COLORS[line % 4];
    pen.stroke();
    if (pulse) {
      const p = clamp((performance.now() - pulse.start) / 800);
      const at = pulse.from + (pulse.to - pulse.from) * p;
      const light = down ? pen.createLinearGradient(0, at - 110, 0, at + 110) : pen.createLinearGradient(at - 110, 0, at + 110, 0);
      light.addColorStop(0, 'rgba(255,255,255,0)'); light.addColorStop(0.5, '#fff'); light.addColorStop(1, 'rgba(255,255,255,0)');
      pen.strokeStyle = light;
      pen.globalAlpha = 1;
      pen.stroke();
    }
  }
  pen.globalAlpha = 1;
  if (pulse && performance.now() - pulse.start > 800) pulse = null;
};

// They sway while someone is here to see it, then come to rest, so an open page does not use up a battery.
let shown = false;
let frame = 0;
let last = 0;
let now = 0;
let speed = 1;
let awake = performance.now();
const tick = (ms) => {
  const passed = Math.min(0.05, (ms - last) / 1000);
  last = ms;
  speed += ((ms - awake < 6000 ? 1 : 0) - speed) * 0.03;
  now += passed * speed;
  slack += (wanted - slack) * 0.09;
  pull *= 0.94;
  draw(now);
  frame = shown && (speed > 0.01 || pulse) ? requestAnimationFrame(tick) : 0;
};
const wake = () => {
  awake = performance.now();
  if (!calm && shown && !frame) { last = awake; frame = requestAnimationFrame(tick); }
};

new ResizeObserver(() => { measure(); draw(now); }).observe(hero);
if (!calm) {
  new IntersectionObserver(([entry]) => {
    shown = entry.isIntersecting;
    if (shown) wake();
  }).observe(hero);
  hero.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'touch') return;
    const box = hero.getBoundingClientRect();
    hand = { at: e.clientX - box.left, off: e.clientY - box.top };
    pull = clamp(pull + e.movementY * 1.6, -70, 70);
    wake();
  });
}

/* The job. */
const step = (name, says, from, to) => {
  job.dataset.step = name;
  $('#status').textContent = says;
  wanted = 0;
  if (calm) { slack = 0; draw(0); } else { pulse = { from: knots.at(from).at, to: knots.at(to).at, start: performance.now() }; wake(); }
};
$('#approve').addEventListener('click', () => {
  const page = $('.page');
  page.inert = false;
  step('sent', 'Approved. Café Marigold has the page.', -3, -2);
  // Where the parts are stacked the customer's phone may still be below the screen.
  if (down) setTimeout(() => $('.theirs').scrollIntoView({ behavior: calm ? 'auto' : 'smooth', block: 'center' }), 350);
});
$('#fine').addEventListener('click', () => step('fine', 'Café Marigold: looks good', -2, -3));

/* The clock runs from one hour to the next as the page moves, and the last one puts the lights out. */
const day = $('.day');
const hours = $('.hours');
const clock = $('.clock span');
const moments = [...document.querySelectorAll('.hours [data-time]')].map((el) => {
  const [h, m] = el.dataset.time.split(':').map(Number);
  return { el, minutes: h * 60 + m };
});
const top = $('.top');
const grounds = [...document.querySelectorAll('[data-tone]:not(.top)')];
day.classList.add('running');

let asked = false;
const look = () => {
  asked = false;
  // Read first, write after: the page is laid out once.
  const line = innerHeight * 0.5;
  const at = moments.map(({ el }) => { const b = el.getBoundingClientRect(); return b.top + Math.min(b.height / 2, innerHeight * 0.4); });
  const box = hours.getBoundingClientRect();
  const ground = grounds.findLast((el) => el.getBoundingClientRect().top <= 34) || grounds[0];
  let minutes = moments[0].minutes;
  for (let i = 1; i < at.length; i += 1) {
    if (line < at[i - 1]) break;
    // It rests at each hour for a while before it runs on.
    const t = ease(clamp((clamp((line - at[i - 1]) / (at[i] - at[i - 1])) - 0.42) / 0.5));
    minutes = moments[i - 1].minutes + (moments[i].minutes - moments[i - 1].minutes) * t;
  }
  const shows = Math.round(minutes);
  const text = `${String(Math.floor(shows / 60)).padStart(2, '0')}:${String(shows % 60).padStart(2, '0')}`;
  const night = shows >= 1050;
  if (clock.textContent !== text) clock.textContent = text;
  day.classList.toggle('night', night);
  hours.style.setProperty('--seen', `${clamp((line + innerHeight * 0.4 - box.top) / box.height) * 100}%`);
  const tone = ground === day && night ? 'night' : ground.dataset.tone;
  if (top.dataset.tone !== tone) {
    top.dataset.tone = tone;
    $('meta[name="theme-color"]').content = { red: '#8e1f2f', light: '#f4f5f7', night: '#0b0c0f' }[tone];
  }
};
const ask = () => { if (!asked) { asked = true; requestAnimationFrame(look); } };
addEventListener('scroll', ask, { passive: true });
addEventListener('resize', ask);
look();

new IntersectionObserver(([entry], watch) => {
  if (!entry.isIntersecting) return;
  entry.target.classList.add('on');
  watch.disconnect();
}, { threshold: 0.3 }).observe($('.chart'));

/* The app is fetched when someone is likely to go there, so signing up opens at once. */
const fetchApp = () => {
  if (navigator.connection?.saveData || fetchApp.did) return;
  fetchApp.did = true;
  (window.APP_FILES || []).forEach((href) => {
    const link = document.createElement('link');
    link.rel = 'prefetch';
    link.href = href;
    document.head.append(link);
  });
};
document.querySelectorAll('a[href="/register"], a[href="/login"]').forEach((link) => {
  ['pointerenter', 'touchstart', 'focus'].forEach((name) => link.addEventListener(name, fetchApp, { passive: true, once: true }));
});
$('#approve').addEventListener('click', fetchApp);
