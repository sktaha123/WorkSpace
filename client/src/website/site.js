// What works on the website: the first screen that follows the scroll, the
// pictures that come in, and the customer's answer. The page can be
// read without this file.
const $ = (selector, inside = document) => inside.querySelector(selector);
const all = (selector, inside = document) => [...inside.querySelectorAll(selector)];
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

/* The customer's page answers */
all('button[data-says]').forEach((button) => button.addEventListener('click', () => {
  button.parentNode.hidden = true;
  $('.thanks', button.closest('.panel')).textContent = button.dataset.says;
}));

/* The answers to the five questions and the pictures of the other features come in as they are reached. */
const reached = new IntersectionObserver((entries) => entries.forEach(({ isIntersecting, target }) => {
  if (!isIntersecting) return;
  reached.unobserve(target);
  target.classList.add('on');
}), { rootMargin: '99999px 0px -18% 0px' }); // what is above counts too: someone may jump past it
all('.swap li, .more .wrap > ul > li').forEach((line) => reached.observe(line));

/* The first screen. Six parts let go, become one app, and then come forward one by one. Where everything stands follows
   from how far the page is scrolled, counted in heights of the screen; the page itself scrolls as any page does. */
const between = (from, to, t) => from + (to - from) * t;
const part = (value, from = 0, to = 1) => Math.min(1, Math.max(0, (value - from) / (to - from)));
const soft = (t) => t * t * (3 - 2 * t);
const BAR = 68; // the height of the top bar
const FIRST_PART = 1.95; // here the first part stands in front
const PER_PART = 0.8;
// While they fly: how far each card goes sideways and up or down, and how much it turns.
const FLIGHT = [[-0.05, -0.1, -7], [0.02, -0.13, 5], [0.07, -0.05, 8], [-0.08, 0.05, 6], [-0.01, 0.1, -5], [0.06, 0.08, -8]];
const startShow = () => {
  document.documentElement.classList.add('run');
  const show = $('.show');
  const pin = $('.pin', show);
  const cards = all('.card', pin);
  const tells = all('.tell', pin);
  const dock = all('.dock button', pin);
  const [shell, white, intro] = ['.shell', '.white', '.intro'].map((name) => $(name, pin));
  const upright = matchMedia('(max-width: 44.99rem), (max-width: 64rem) and (orientation: portrait)');
  let at;

  // Every place a card can have: [x, y, size].
  const measure = () => {
    const W = pin.clientWidth;
    const H = pin.clientHeight;
    const small = upright.matches;
    const w = small ? 220 : 340;
    const h = small ? 190 : 330;
    const cols = small ? 2 : 3;
    const rows = 6 / cols;
    const paper = small ? [W, Math.max(intro.offsetHeight, ...tells.map((tell) => tell.offsetHeight))] : [W * 0.41, H];
    const left = small ? 0 : paper[0];
    const top = small ? paper[1] : 0;
    const wide = W - left;
    const high = H - top;
    const grid = (x, y, width, height, size, gap) => {
      const x0 = x + (width - cols * w * size - (cols - 1) * gap) / 2;
      const y0 = y + (height - rows * h * size - (rows - 1) * gap) / 2;
      return cards.map((_, k) => [x0 + (k % cols) * (w * size + gap), y0 + Math.floor(k / cols) * (h * size + gap), size]);
    };
    const gap = small ? 10 : Math.min(20, wide * 0.022);
    const start = grid(left, top, wide, high, Math.min((high - (small ? 28 : 72) - (rows - 1) * gap) / rows / h, (wide - (small ? 32 : 72) - (cols - 1) * gap) / cols / w), gap);

    const room = small ? 10 : 14;
    const side = small ? 0 : Math.min(210, W * 0.16);
    const head = small ? 52 : 0;
    const size = Math.min((H - (small ? 40 : 76) - head - (rows + 1) * room) / rows / h, (W - (small ? 24 : 110) - side - (cols + 1) * room) / cols / w, 1.25);
    const appW = side + cols * w * size + (cols + 1) * room;
    const appH = head + rows * h * size + (rows + 1) * room;
    const appX = (W - appW) / 2;
    const appY = (H - appH) / 2;

    const space = small ? 8 : 12;
    const tiny = Math.min(small ? 46 : 92, (wide - 40 - 5 * space) / 6);
    const dockY = H - (h * tiny) / w - (small ? 12 : 26);
    const row = cards.map((_, k) => [left + (wide - 6 * tiny - 5 * space) / 2 + k * (tiny + space), dockY, tiny / w]);
    const large = Math.min((dockY - top - (small ? 24 : 70)) / h, (wide - (small ? 32 : 90)) / w, 1.75);

    at = {
      W, H, small, start, row, appX, appY,
      inApp: grid(appX + side, appY + head, appW - side, appH - head, size, room),
      front: [left + (wide - w * large) / 2, top + (dockY - top - h * large) / 2 + (small ? 0 : 8), large],
    };
    [white.style.width, white.style.height] = paper.map((n) => `${n}px`);
    shell.style.width = `${appW}px`;
    shell.style.height = `${appH}px`;
    dock.forEach((button, k) => { button.style.cssText = `width:${tiny}px;height:${(h * tiny) / w}px;transform:translate(${row[k][0]}px,${dockY}px)`; });
  };

  // What happens on a card happens when it is looked at.
  const waits = cards.map(() => true);
  const play = (k, on) => {
    if (waits[k] === !on) return;
    waits[k] = !on;
    cards[k].classList.toggle('wait', !on);
  };
  cards.forEach((card) => card.classList.add('wait'));
  let greeted = false;

  const paint = () => {
    const u = (scrollY + BAR - show.offsetTop) / at.H;
    if (u > 9) return;
    const { W, H, small } = at;
    const out = soft(part(u, 0.08, 0.6));
    const forward = soft(part(u, 1.45, 1.95));
    const seen = part(u, FIRST_PART, FIRST_PART + 6 * PER_PART) * 6;
    const now = Math.min(5, Math.floor(seen));
    const turn = now < 5 ? now + soft(part(seen - now, 0.76, 1)) : 5;
    const away = (much) => (small ? `translateY(${-much}%)` : `translateX(${-much}%)`);
    pin.classList.toggle('idle', u < 0.06);
    white.style.transform = away(out * (1 - forward) * 101);
    intro.style.transform = away(out * 110);
    intro.style.visibility = out >= 1 ? 'hidden' : '';
    const whole = soft(part(u, 0.55, 1)) * (1 - soft(part(u, 1.45, 1.75)));
    shell.style.opacity = whole;
    shell.style.transform = `translate(${at.appX}px,${at.appY + (1 - whole) * 30}px)`;
    cards.forEach((card, k) => {
      const t = soft(part(u, 0.12 + k * 0.06, 0.72 + k * 0.06));
      const air = Math.sin(t * Math.PI);
      const near = soft(part(1 - Math.abs(k - turn)));
      const [x, y, size] = at.start[k].map((from, n) => {
        const flying = between(from, at.inApp[k][n], t) + (n < 2 ? FLIGHT[k][n] * [W, H][n] * air : 0);
        return between(flying, between(at.row[k][n], at.front[n], near), forward);
      });
      card.style.transform = `translate(${x.toFixed(2)}px,${y.toFixed(2)}px) rotate(${(FLIGHT[k][2] * air * (small ? 0.6 : 1)).toFixed(2)}deg) scale(${size.toFixed(4)})`;
      card.style.zIndex = near > 0.5 && forward > 0.1 ? 9 : 1;
      if (forward > 0.5) play(k, near > 0.7);
      else if (u > 0.02 || greeted) play(k, true);
      const words = forward >= 0.6 ? part(near, 0.58, 1) * part(forward, 0.6, 1) : 0;
      tells[k].style.opacity = words; // never hidden outright, so a screen reader finds all six
      tells[k].style.transform = `translateY(${(1 - words) * (k < turn ? -24 : 24)}px)`;
      dock[k].style.visibility = forward > 0.95 ? 'visible' : 'hidden';
    });
  };

  dock.forEach((button, k) => button.addEventListener('click', () => {
    scrollTo({ top: show.offsetTop - BAR + (FIRST_PART + (k + 0.38) * PER_PART) * at.H, behavior: 'instant' });
  }));
  let due = false;
  addEventListener('scroll', () => {
    if (due) return;
    due = true;
    requestAnimationFrame(() => { due = false; paint(); });
  }, { passive: true });
  const again = () => { measure(); paint(); };
  again();
  new ResizeObserver(again).observe(pin);
  document.fonts.ready.then(again);
  // On arrival the parts do their little thing one after the other.
  cards.forEach((_, k) => setTimeout(() => play(k, true), 500 + k * 260));
  setTimeout(() => { greeted = true; }, 2300);
};
if (!calm) startShow();

const look = () => $('.top').classList.toggle('down', scrollY > 8);
addEventListener('scroll', look, { passive: true });
look();

/* The app itself is fetched when someone is likely to go there, so signing up opens at once. */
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
