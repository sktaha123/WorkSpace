// What moves on the website: one story on the owner's phone. The page says how far the story is; the messages, the phone
// and the strands follow it with a little delay, so a mouse wheel looks as smooth as a finger. What is inside the phone
// is moved by the browser itself. Everything can be read without this file.
const $ = (selector) => document.querySelector(selector);
const all = (selector, inside = document) => [...inside.querySelectorAll(selector)];
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const clamp = (n, low = 0, high = 1) => Math.min(high, Math.max(low, n));
const ease = (t) => t * t * (3 - 2 * t);
const mix = (a, b, t) => a + (b - a) * t;
const span = (n, from, to) => ease(clamp((n - from) / (to - from)));

const top = $('.top');
const story = $('.story');
const scene = $('.scene');
const phone = $('.phone');
const canvas = $('.scene canvas');
const steps = all('.steps li');
const screens = all('.screen');
const pile = all('.pile .msg');
const grounds = all('[data-tone]:not(.top)');
const LAST = steps.length - 1;

document.documentElement.classList.add('running');
screens.forEach((screen) => all('li, .bubble, .made', screen).forEach((el, n) => {
  el.style.setProperty('--n', n);
  if (!screen.matches('.lock:not(.calm)')) el.classList.add('cue');
}));

/* Where things are. Measured when the size changes, never while the page moves. */
// Where each message lies in the mess, as a part of the screen, and how far it is turned.
const WIDE = [[0.62, 0.16, -5], [0.9, 0.3, 6], [0.91, 0.82, 4], [0.66, 0.46, 5], [0.87, 0.57, -7], [0.68, 0.92, -4], [0.42, 0.87, 6], [0.16, 0.9, -5], [0.2, 0.17, 5]];
// On phones they lie below the words, so the height counts from there, and only these six are used.
const TALL = [[0.42, 0.03, -5], [0.6, 0.22, 4], [0.41, 0.41, 5], [0.6, 0.6, -4], [0.42, 0.79, 5], [0.6, 0.97, -4]];
let room = null;
const measure = () => {
  const wide = innerWidth >= 1024;
  const w = scene.clientWidth;
  const h = scene.querySelector('.wrap').clientHeight;
  const wrap = scene.querySelector('.wrap');
  const ratio = Math.min(devicePixelRatio || 1, 1.5);
  const deep = scene.clientHeight;
  // Only the part of the screen where strands can be: every pixel costs time on a slow phone.
  // Its place is in site.css.
  const left = canvas.offsetLeft;
  const area = canvas.offsetHeight;
  canvas.style.transform = '';
  canvas.width = Math.round(canvas.offsetWidth * ratio);
  canvas.height = Math.round(area * ratio);
  const pen = canvas.getContext('2d');
  pen.setTransform(ratio, 0, 0, ratio, -left * ratio, 0);
  room = {
    wide, w, h, deep, pen,
    // On phones the owner's phone stands right under the words of each step.
    under: steps.map((el) => $('.steps').offsetTop + el.offsetTop + el.offsetHeight + 56),
    x: wrap.offsetLeft + phone.offsetLeft + phone.offsetWidth / 2,
    y: wide ? phone.offsetTop + phone.offsetHeight / 2 : 0,
    tall: phone.offsetHeight,
    msg: { w: pile[0].offsetWidth, h: pile[0].offsetHeight },
  };
};

const below = (at) => {
  const i = Math.min(LAST - 1, Math.floor(at));
  return mix(room.under[i], room.under[i + 1], ease(at - i));
};

/* The strands: down the screen and through the phone. */
const RED = ['#e8877f', '#f0b3a6', '#d9583f', '#c0404f'];
const LIGHT = ['#d23a50', '#ec6842', '#a32739', '#f0aaa0'];
const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const FROM = RED.map(rgb);
const TO = LIGHT.map(rgb);
let light = null; // when a light started to run down the strands
const weave = (at, time) => {
  const { pen, w, deep: h, wide, x: middle } = room;
  const loose = 1 - span(at, 1.25, 1.95);
  const mess = span(at, 0.2, 1) * loose;
  const end = span(at, LAST - 0.6, LAST);
  const lines = 14;
  const points = wide ? 32 : 22;
  if (!wide) canvas.style.transform = `translateY(${below(at) - 56}px)`;
  const down = 56; // the top of the owner's phone, in the canvas of a phone
  pen.clearRect(0, 0, w, h);
  pen.lineWidth = 1.5;
  pen.lineJoin = 'round';
  const pulse = light === null ? -1 : (performance.now() - light) / 1100;
  for (let line = 0; line < lines; line += 1) {
    const u = line / (lines - 1) - 0.5;
    const slot = line % 7;
    const rest = (slot - 3) * 4 * 1.92; // the seven places where the page goes on: see strands() in parts.js
    let px = 0;
    let py = 0;
    pen.beginPath();
    for (let i = 0; i <= points; i += 1) {
      const t = i / points;
      const free = Math.sin(t * Math.PI);
      if (!wide) {
        // Phones have no room beside the owner's phone: here they are a ribbon that runs across, behind its top edge.
        const bend = Math.sin(t * 5 + at * 2.4 + time * 0.3);
        const px2 = t * (w + 40) - 20;
        const py2 = down + 12 + bend * 32 + u * (26 + 260 * mess) * Math.cos(t * 6 + at * 1.7 + line * 0.06 + time * 0.2)
          + mess * (110 + Math.sin(t * (9 + (line % 5) * 3) + line * 2.1 + time * (3 + (line % 3))) * 40);
        if (i) pen.quadraticCurveTo(px, py, (px + px2) / 2, (py + py2) / 2); else pen.moveTo(px2, py2);
        px = px2;
        py = py2;
        continue;
      }
      const turn = Math.cos(t * 5.5 + line * 0.05 + time * 0.25);
      // Loose, they hang in a wide curtain; in the mess it shakes; in order they are one cord that swings with the page.
      const hang = u * mix(260, 620, mess) * turn + Math.sin(t * 4 + 0.6 + time * 0.2) * 130
        + mess * Math.sin(t * (8 + (line % 5) * 3) + line * 2.1 + time * (3 + (line % 3))) * 34;
      const cord = rest * (0.6 + 3 * free * Math.abs(turn)) + 250 * free * Math.sin(t * Math.PI * 2 + at * Math.PI + Math.sin(time * 0.3) * 0.12);
      const x = middle + mix(mix(cord, hang, loose), rest, end * t ** 3 + (1 - loose) * t ** 12);
      const y = t * (h + 8);
      if (i) pen.quadraticCurveTo(px, py, (px + x) / 2, (py + y) / 2); else pen.moveTo(x, y);
      px = x;
      py = y;
    }
    pen.lineTo(px, py);
    const a = FROM[line % 4];
    const b = TO[slot % 4];
    pen.globalAlpha = mix(0.4 + 0.5 * Math.abs(Math.sin(line * 2.4)), 1, 1 - loose);
    pen.strokeStyle = `rgb(${a.map((c, k) => Math.round(mix(b[k], c, loose))).join()})`;
    pen.stroke();
    if (pulse >= 0 && pulse < 1 && line < 7) {
      const p = pulse * ((wide ? h : w) + 300) - 150;
      const glow = wide ? pen.createLinearGradient(0, p - 130, 0, p + 130) : pen.createLinearGradient(p - 90, 0, p + 90, 0);
      const c = loose > 0.5 ? '255,255,255' : '236,104,66';
      glow.addColorStop(0, `rgba(${c},0)`); glow.addColorStop(0.5, `rgb(${c})`); glow.addColorStop(1, `rgba(${c},0)`);
      pen.strokeStyle = glow;
      pen.lineWidth = 3;
      pen.stroke();
      pen.lineWidth = 1.5;
    }
  }
  pen.globalAlpha = 1;
  if (!wide) {
    // The words must stay easy to read, so the strands fade out before them.
    const fade = pen.createLinearGradient(0, 0, 0, 24);
    fade.addColorStop(0, '#000'); fade.addColorStop(1, 'transparent');
    pen.globalCompositeOperation = 'destination-out';
    pen.fillStyle = fade;
    pen.fillRect(0, 0, w, 24);
    pen.globalCompositeOperation = 'source-over';
  }
  if (pulse >= 1) light = null;
};

/* The phone, the messages and the photo. */
const arrange = (at, time) => {
  const { wide, w, h, x, y, tall, msg, under } = room;
  const down = wide ? 0 : below(at);
  const pull = Math.sin(span(at, 1.3, 2) * Math.PI); // it gives a little when everything lands in it
  phone.style.transform = `translateY(${down}px) rotate(${wide ? mix(5, 0, span(at, 1.2, 2)) : 0}deg) scale(${1 + pull * 0.05})`;
  // The middle of the phone, or what can be seen of it.
  const cy = wide ? y : (down + Math.min(h, down + tall)) / 2;
  const places = wide ? WIDE : TALL;
  pile.forEach((el, n) => {
    if (!places[n]) return;
    const out = span(at, 0.12 + n * 0.055, 0.5 + n * 0.055);
    const back = span(at, 1.2 + n * 0.045, 1.55 + n * 0.045);
    const far = out * (1 - back);
    if (!far && el.style.opacity === '0') return;
    const [fx, fy, turn] = places[n];
    const sway = calm ? 0 : Math.sin(time * 1.6 + n * 1.7) * 5 * far;
    const mx = mix(x, w * fx, far) - msg.w / 2;
    // They come up in a bow and go back in a bow.
    const my = mix(cy, wide ? h * fy : mix(under[1], h, fy), far) - msg.h / 2 - Math.sin(far * Math.PI) * 60 + sway;
    el.style.opacity = clamp(far * 5);
    el.style.transform = `translate(${mx}px, ${my}px) rotate(${turn * far + (1 - far) * 20 * (n % 2 ? 1 : -1)}deg) scale(${mix(0.25, 1, far)})`;
  });
};

/* Which step it is. */
const GROUND = (n) => (n < 2 ? 'red' : n < LAST ? 'light' : 'night');
let step = 0;
let words = 0;
const tell = (goal) => {
  const next = Math.round(goal);
  if (next === step) return;
  step = next;
  steps.forEach((el, i) => { el.classList.toggle('now', i === step); el.classList.toggle('past', i < step); });
  screens.forEach((el) => el.classList.toggle('now', el.dataset.steps.split(' ').includes(String(step))));
  const ground = GROUND(step);
  story.dataset.ground = ground;
  // The words change once, half way through the change of the ground, when both colours can be read.
  clearTimeout(words);
  words = setTimeout(() => story.classList.toggle('ink', ground === 'light'), calm ? 0 : 200);
  if (!calm) light = performance.now();
};

let goal = 0;    // where the page is, in steps
let at = 0;      // where the picture is
let time = 0;
let before = 0;
let moved = 0;
let seen = true;
let frame = 0;
const play = (ms) => {
  const passed = Math.min(0.05, Math.max(0, ms - before) / 1000);
  before = ms;
  if (calm) at = goal; else { at += (goal - at) * (1 - Math.exp(-passed * 8)); time += passed; }
  if (Math.abs(goal - at) < 0.001) at = goal;
  weave(at, time);
  arrange(at, time);
  // Everything rests a few seconds after the page does, so an open page does not use up a battery.
  frame = seen && (at !== goal || light !== null || (!calm && ms - moved < 6000)) ? requestAnimationFrame(play) : 0;
};
const move = () => {
  moved = performance.now();
  if (!frame && seen) { before = moved; frame = requestAnimationFrame(play); }
};

let asked = false;
const look = () => {
  asked = false;
  const box = story.getBoundingClientRect();
  const ground = grounds.findLast((el) => el.getBoundingClientRect().top <= 34) || grounds[0];
  // It rests at every step for a while before it goes on.
  const way = clamp(-box.top / (box.height - innerHeight)) * LAST;
  const part = Math.min(LAST - 1, Math.floor(way));
  const next = part + ease(clamp((way - part - 0.18) / 0.64));
  if (next !== goal) { goal = next; tell(goal); move(); }
  const tone = ground === story ? GROUND(step) : ground.dataset.tone;
  if (top.dataset.tone !== tone) {
    top.dataset.tone = tone;
    $('meta[name="theme-color"]').content = { red: '#8e1f2f', light: '#f4f5f7', night: '#0b0c0f' }[tone];
  }
};
const ask = () => { if (!asked) { asked = true; requestAnimationFrame(look); } };
addEventListener('scroll', ask, { passive: true });
new ResizeObserver(() => { measure(); look(); at = goal; weave(at, time); arrange(at, time); move(); }).observe(scene);
new IntersectionObserver(([entry]) => { seen = entry.isIntersecting; if (seen) move(); }).observe(story);

// The phone shakes when a message comes in on the first screen.
all('.lock:not(.calm) .msg').forEach((el) => el.addEventListener('animationstart', () => {
  phone.classList.remove('buzz');
  requestAnimationFrame(() => phone.classList.add('buzz'));
}));

$('#approve').addEventListener('click', () => {
  $('#approve').closest('.screen').classList.add('approved');
  $('#status').textContent = 'Approved. Your customer can see it.';
  if (!calm) { light = performance.now(); move(); }
});

/* Further down, headings and lists come in once. */
const once = new IntersectionObserver((entries) => entries.forEach((entry) => {
  if (!entry.isIntersecting) return;
  entry.target.classList.add('on');
  once.unobserve(entry.target);
}), { rootMargin: '0px 0px -12% 0px' });
all('.wrap > .big, .two > div, .questions details, .last').forEach((el) => { el.classList.add('cue', 'once'); once.observe(el); });

// The photos come after the page itself, before anyone gets to them.
const photos = () => all('[data-src]').forEach((el) => { el.src = el.dataset.src; });
if (document.readyState === 'complete') photos(); else addEventListener('load', photos);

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
all('a[href="/register"], a[href="/login"]').forEach((link) => {
  ['pointerenter', 'touchstart', 'focus'].forEach((name) => link.addEventListener(name, fetchApp, { passive: true, once: true }));
});
$('#approve').addEventListener('click', fetchApp);
