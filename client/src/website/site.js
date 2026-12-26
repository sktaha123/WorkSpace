// What moves on the website: the strands behind the first screen, the job you can approve, the story of a company that
// gets out of its mess, and the clock of the day. Everything can be read and used without this file, except approving the job.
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

/* The story. How far the page has moved through it says how tangled the strands are, and where the slips of paper lie:
   nowhere, all over the place, or in a row. Everything follows the page with a little delay, so a mouse wheel looks as
   smooth as a finger. */
const story = $('.story');
const scene = $('.scene');
const web = scene.querySelector('canvas');
const ink = web.getContext('2d');
const steps = [...document.querySelectorAll('.steps li')];
const slips = [...document.querySelectorAll('.slips li')];
const MESS = [[0.42, 0.1, -6], [0.66, 0.29, 5], [0.4, 0.5, 6], [0.64, 0.69, -5], [0.46, 0.89, 4]];
const STARTS = [0, 0.13, 0.36, 0.57, 0.77];
const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const LOOSE = COLORS.map(rgb);
const TIDY = ['#d23a50', '#ec6842', '#a32739', '#f0aaa0'].map(rgb);
const mix = (a, b, t) => a + (b - a) * t;
const span = (t, from, to) => ease(clamp((t - from) / (to - from)));
story.classList.add('live');
slips.forEach((el, n) => el.style.setProperty('--n', n));

let room = { w: 0, h: 0 };
const plan = () => {
  // Moving lines do not need every pixel of a sharp screen, and slow phones cannot draw them all in time.
  const ratio = Math.min(devicePixelRatio || 1, 1.5);
  const wide = innerWidth >= 1024;
  room = { w: scene.clientWidth, h: scene.clientHeight, wide };
  web.width = Math.round(room.w * ratio);
  web.height = Math.round(room.h * ratio);
  ink.setTransform(ratio, 0, 0, ratio, 0, 0);
  const box = scene.getBoundingClientRect();
  const inner = $('.hours').getBoundingClientRect();
  room.left = inner.left - box.left;
  room.inner = inner.width;
  room.middle = room.left + inner.width / 2;
  // Where the slips may lie about: beside the words, or under them.
  const words = $('.steps');
  const list = $('.slips');
  const high = scene.querySelector('.wrap').clientHeight;
  const area = wide ? { x: room.middle, y: high * 0.13, w: room.w - room.middle, h: high * 0.8 } : { x: 0, y: words.offsetTop + words.offsetHeight + 16, w: room.w, h: high - words.offsetTop - words.offsetHeight - 32 };
  room.slips = slips.map((el, i) => ({
    x: area.x + area.w * MESS[i][0] - (list.getBoundingClientRect().left - box.left + el.offsetWidth / 2),
    y: area.y + area.h * MESS[i][1] - (el.offsetTop + el.offsetHeight / 2),
  }));
};

const weave = (p, time) => {
  const tidy = span(p, 0.57, 0.75);
  const mess = span(p, 0.1, 0.5) * (1 - tidy);
  const { w, h, wide, middle, inner } = room;
  ink.clearRect(0, 0, w, h);
  ink.lineWidth = mix(1.25, 1.5, tidy);
  ink.lineJoin = 'round';
  const lines = wide ? 18 : 12;
  const points = wide ? 56 : 44;
  for (let line = 0; line < lines; line += 1) {
    const slot = line % 7;
    const u = line / (lines - 1) - 0.5;
    // The last place of each line is where the day begins: see strands() in parts.js.
    const end = middle + inner * 0.01 * (slot - 3) * 0.35 * Math.cos(slot * 0.12);
    const enter = wide ? 0 : point(size.h, Math.round(line * (LINES - 1) / (lines - 1)), now);
    const s1 = Math.sin(line * 12.9) * 6;
    const s2 = Math.sin(line * 78.2) * 6;
    let px = 0;
    let py = 0;
    ink.beginPath();
    for (let i = 0; i <= points; i += 1) {
      const t = i / points;
      const arch = Math.sin(t * Math.PI);
      const free = arch ** 0.6;
      // Loose: in from the side (or from above on phones), once around, and out at the bottom.
      const turn = Math.cos(t * 7 + line * 0.03);
      let x = wide ? mix(w + 60, end, ease(t)) + arch * w * 0.12 * Math.sin(t * 5) : mix(enter, end, ease(t)) + arch * w * 0.3 * Math.sin(t * 7.5);
      let y = wide ? mix(h * 0.16, h + 10, t ** 1.3) : t * (h + 10);
      x += u * free * (wide ? 150 : 80) * turn;
      y += u * (wide ? 90 * (1 - t) + 60 * free : 0) * turn;
      if (mess && tidy < 1) {
        const reach = mess * free;
        const cx = wide ? w * 0.74 : w * 0.5;
        const cy = wide ? h * 0.52 : h * 0.62;
        x = mix(x, cx + w * (wide ? 0.21 : 0.42) * (Math.sin(t * (9 + (line % 5) * 2) + s1 + time * 0.16) + 0.35 * Math.sin(t * 23 + s2)), reach);
        y = mix(y, cy + h * (wide ? 0.3 : 0.27) * (Math.cos(t * (8 + (line % 4) * 2.3) + s2 + time * 0.13) + 0.35 * Math.cos(t * 21 + s1)), reach);
      }
      x = mix(x, end, tidy);
      y = mix(y, t * (h + 10), tidy);
      x += Math.sin(time * 0.7 + line * 0.7 + t * 6) * 4 * free * (1 - tidy);
      // Curves through the middle of each piece: round with few points.
      if (i) ink.quadraticCurveTo(px, py, (px + x) / 2, (py + y) / 2); else ink.moveTo(x, y);
      px = x;
      py = y;
    }
    ink.lineTo(px, py);
    const from = LOOSE[line % 4];
    const to = TIDY[slot % 4];
    ink.globalAlpha = mix(0.45 + 0.5 * Math.abs(Math.sin(line * 2.4)), 1, tidy);
    ink.strokeStyle = `rgb(${from.map((c, k) => Math.round(mix(c, to[k], tidy))).join()})`;
    ink.stroke();
  }
};

const place = (p) => slips.forEach((el, i) => {
  const here = span(p, 0.15 + i * 0.065, 0.23 + i * 0.065);
  const row = span(p, 0.58 + i * 0.012, 0.72 + i * 0.012);
  const { x, y } = room.slips[i];
  const lift = (1 - here) * 60;
  el.style.opacity = here;
  el.style.transform = `translate(${x * (1 - row)}px, ${(y + lift) * (1 - row)}px) rotate(${MESS[i][2] * (1 - row)}deg) scale(${mix(0.84, 1, row)})`;
});

let goal = 0;     // where the page is, 0 to 1
let at = 0;       // where the picture is
let told = -1;
let clear = false;
let seen = false;
let turning = 0;
let before = 0;
let moved = 0;
let swaying = 0;
let later = 0;
const tell = () => {
  const next = STARTS.findLastIndex((from) => goal >= from);
  if (next !== told) {
    told = next;
    steps.forEach((el, i) => { el.classList.toggle('now', i === next); el.classList.toggle('past', i < next); });
    story.classList.toggle('solved', next === 4);
  }
  if (clear !== goal > 0.62) {
    clear = !clear;
    story.classList.toggle('clear', clear);
    clearTimeout(later);
    later = setTimeout(() => story.classList.toggle('night', clear), calm ? 0 : 230);
  }
};
const play = (ms) => {
  const passed = Math.min(0.05, (ms - before) / 1000);
  before = ms;
  at = calm ? goal : at + (goal - at) * (1 - Math.exp(-passed * 9));
  if (Math.abs(goal - at) < 0.0005) at = goal;
  swaying += calm ? 0 : passed;
  weave(at, swaying);
  place(at);
  // They sway for a moment after the page stops, then rest.
  turning = seen && (at !== goal || (!calm && ms - moved < 4000 && at < 0.7)) ? requestAnimationFrame(play) : 0;
};
const move = () => {
  if (!turning && seen) { before = performance.now(); turning = requestAnimationFrame(play); }
};
const follow = (box, height) => {
  const to = clamp(-box.top / (box.height - height));
  if (to === goal && told >= 0) return;
  goal = to;
  moved = performance.now();
  tell();
  move();
};
new ResizeObserver(() => { plan(); at = goal; weave(at, swaying); place(at); }).observe(scene);
new IntersectionObserver(([entry]) => {
  seen = entry.isIntersecting;
  moved = performance.now();
  move();
}, { rootMargin: '20% 0px' }).observe(story);

/* The day. The clock turns to the hour of the part that is read, and the last one puts the lights out. The page only says
   which part that is; the browser moves the rest by itself, so nothing waits for the scrolling. */
const day = $('.day');
const hours = $('.hours');
const thread = $('.thread');
const strands = $('.strands');
const moments = [...document.querySelectorAll('.hours [data-time]')];
const top = $('.top');
const grounds = [...document.querySelectorAll('[data-tone]:not(.top)')];
document.documentElement.classList.add('running');
day.classList.add('running');

const clock = $('.clock span');
clock.innerHTML = moments[0].dataset.time.replace(/\d/g, () => `<span class="wheel"><span>${'0123456789'.replace(/\d/g, '<i>$&</i>')}</span></span>`);
const wheels = [...clock.querySelectorAll('.wheel > span')];
const turn = (time) => [...time.replace(':', '')].forEach((digit, i) => { wheels[i].style.transform = `translateY(-${digit * 10}%)`; });

let part = -1;
let words = 0;
const read = (next) => {
  if (next === part) return;
  part = next;
  turn(moments[part].dataset.time);
  const dark = part === moments.length - 1;
  if (dark === day.classList.contains('dark')) return;
  day.classList.toggle('dark', dark);
  clearTimeout(words);
  words = setTimeout(() => day.classList.toggle('night', dark), calm ? 0 : 230);
};

let asked = false;
const look = () => {
  asked = false;
  // Read first, write after: the page is laid out once.
  const height = innerHeight;
  const box = hours.getBoundingClientRect();
  const tale = story.getBoundingClientRect();
  // The strands of the day begin at the very top of it, where those of the story end.
  const lift = box.top - day.getBoundingClientRect().top;
  const ground = grounds.findLast((el) => el.getBoundingClientRect().top <= 34) || grounds[0];
  const next = Math.max(0, moments.findLastIndex((el) => el.getBoundingClientRect().top <= height * 0.45));
  const full = box.height + lift;
  const drawn = height - (box.top - lift);
  const hidden = full - clamp(drawn - height * 0.1 * clamp(drawn / height - 0.5), 0, full);
  follow(tale, height);
  read(next);
  if (box.top - lift < height && box.bottom > 0) {
    thread.style.top = `${-lift}px`;
    thread.style.transform = `translateY(${-hidden}px)`;
    strands.style.transform = `translateY(${hidden}px)`;
  }
  const tone = ground === day && part === moments.length - 1 ? 'night' : ground === story && clear ? 'light' : ground.dataset.tone;
  if (top.dataset.tone !== tone) {
    top.dataset.tone = tone;
    $('meta[name="theme-color"]').content = { red: '#8e1f2f', light: '#f4f5f7', night: '#0b0c0f' }[tone];
  }
};
const ask = () => { if (!asked) { asked = true; requestAnimationFrame(look); } };
addEventListener('scroll', ask, { passive: true });
addEventListener('resize', ask);
look();

/* What plays when it is reached: a part of the day line by line, and the large words and lists further down. */
const once = new IntersectionObserver((entries) => entries.forEach((entry) => {
  if (!entry.isIntersecting) return;
  entry.target.classList.add('on');
  once.unobserve(entry.target);
}), { rootMargin: '0px 0px -18% 0px' });
moments.forEach((el) => {
  const piece = el.querySelector('.piece');
  const inside = piece.matches('.evening') ? piece.querySelectorAll('li') : piece.matches('.chat') ? piece.children : piece.querySelectorAll('li, .warn');
  [...el.querySelector('.say').children, ...(piece.matches('.chat') ? [] : [piece]), ...inside].forEach((line, n) => {
    line.classList.add('cue');
    line.style.setProperty('--n', n);
  });
  once.observe(el);
});
document.querySelectorAll('.wrap > .big, .goals .sub, .two > div, .questions details, .last').forEach((el) => { el.classList.add('cue'); once.observe(el); });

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
