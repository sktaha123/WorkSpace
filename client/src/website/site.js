// What works on the website: the first screen that follows the scroll, the copy of the app, and the cloth. The page can
// be read without this file.
const $ = (selector, inside = document) => inside.querySelector(selector);
const all = (selector, inside = document) => [...inside.querySelectorAll(selector)];
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

/* The copy of the app. Nothing leaves the page. */
const app = $('#app');
const current = (button, is) => { if (is) button.setAttribute('aria-current', 'true'); else button.removeAttribute('aria-current'); };
const open = (id) => {
  all('.views > section', app).forEach((view) => { view.hidden = view.id !== `v-${id}`; });
  all('[data-open]', app).forEach((button) => current(button, button.dataset.open === id));
  if (id === 'chat') $('.talk').scrollTop = 1e4;
  // What is decided is gone when the list is opened again.
  if (id === 'reviews' && papers.find((paper) => !paper.hidden)?.matches('.decided')) show(papers.findIndex((paper) => !paper.matches('.decided')));
};

const papers = all('.paper', app);
const picks = all('[data-review]', app);
const show = (n) => {
  papers.forEach((paper, i) => { paper.hidden = i !== n; });
  picks.forEach((pick, i) => current(pick, i === n));
  $('.empty', app).hidden = n !== -1;
};
let decided = 0;
const decide = (paper, yes) => {
  const n = papers.indexOf(paper);
  decided += 1;
  paper.classList.add('decided');
  $('.decide', paper).hidden = true;
  const answer = $('.answer', paper);
  answer.classList.toggle('ok', yes);
  answer.textContent = yes ? `Approved. ${paper.dataset.says}` : 'Sent back. The task is open again.';
  picks[n].parentNode.hidden = true;
  const waiting = $('#waiting');
  waiting.textContent = papers.length - decided;
  waiting.hidden = decided === papers.length;
  // One more project is finished, so the company's goal moves.
  if (yes && n === 0) {
    const goal = $('[data-count]', app);
    goal.dataset.count = 9;
    $('.hint').textContent = 'Open Goals: the finished work moved the first bar further past today’s line.';
    goal.dataset.moves = '';
  }
};

const addTask = (name, about) => {
  const row = $('.tasks li', app).cloneNode(true);
  row.className = 'new';
  $('b', row).textContent = name;
  $('small', row).textContent = about;
  $('button', row).textContent = 'Start';
  $('button', row).disabled = false;
  $('.tasks', app).prepend(row);
};
const say = (text) => {
  const row = document.createElement('li');
  row.className = 'mine new';
  const p = document.createElement('p');
  const at = document.createElement('time');
  at.textContent = 'now';
  p.append(text, ' ', at);
  row.append(p);
  $('.talk').append(row);
  $('.talk').scrollTo({ top: 1e4, behavior: calm ? 'auto' : 'smooth' });
};

app.addEventListener('click', (event) => {
  const button = event.target.closest('button');
  if (!button) return;
  const { dataset } = button;
  if (dataset.open) {
    open(dataset.open);
    const goal = $('[data-moves]', app);
    if (dataset.open === 'goals' && goal) {
      delete goal.dataset.moves;
      setTimeout(() => $('.bar', goal).style.setProperty('--v', '75%'), 350);
    }
  } else if (dataset.review) show(Number(dataset.review));
  else if ('yes' in dataset || 'back' in dataset) decide(button.closest('.paper'), 'yes' in dataset);
  else if ('task' in dataset) {
    const done = button.textContent !== 'Start';
    button.textContent = done ? 'Done' : 'Mark done';
    button.disabled = done;
  } else if ('make' in dataset) {
    addTask('Send the price list to Sharma Traders', 'Today, from the chat');
    button.textContent = 'It is in My work';
    button.disabled = true;
  } else if ('in' in dataset) {
    const here = button.getAttribute('aria-pressed') !== 'true';
    button.setAttribute('aria-pressed', here);
    $('small', button).textContent = here ? 'Present' : 'Not in yet';
    $('#in').textContent = all('[data-in][aria-pressed="true"]', app).length;
  }
});
$('.say').addEventListener('submit', (event) => {
  event.preventDefault();
  const field = $('#say');
  const text = field.value.trim();
  if (text) say(text);
  field.value = '';
});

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

const photos = $('.m-photos');
$('input', photos).addEventListener('input', ({ target }) => {
  photos.classList.add('held');
  photos.style.setProperty('--cut', `${target.value}%`);
});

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

const cloth = $('.stage .cloth');
const look = () => $('.top').classList.toggle('down', scrollY > 8);
addEventListener('scroll', look, { passive: true });
look();

/* The cloth moves as if someone breathed on it. The picture behind stays when a device is slow or wants no motion. */
const SHADER = `precision highp float;uniform vec2 size;uniform float time;uniform float zoom;
float rnd(float n){return fract(sin(n*12.9898)*43758.5453);}
float fold(vec2 q){float u=q.x/2400.,v=q.y/1300.;return 120.*sin(u*4.1+v*2.3+.4+time*.21)+62.*sin(u*9.2-v*5.1+1.9-time*.17)+26.*sin(u*17.+v*9.+.7+time*.26)*sin(v*3.+1.)+90.*sin(v*3.1+u*1.7+time*.12);}
void main(){vec2 q=vec2(gl_FragCoord.x,size.y-gl_FragCoord.y)*zoom;float d=fold(q);float sx=(fold(q+vec2(2.,0.))-d)*.5,sy=(fold(q+vec2(0.,2.))-d)*.5;
float t=(q.y+d)/7.;float k=floor(t),f=t-k,r=rnd(k);float n=1./sqrt(1.+sx*sx*4.84+sy*sy*1.96);float l=clamp(.5+.9*(-sx*1.5+sy*.75)*n,0.,1.);
float s=clamp((l-.72)/.28,0.,1.);float th=pow(sin(3.14159*f),.7);float tw=.5+.5*sin((q.x+rnd(k*7.)*90.)/3.1+f*3.);
float g=clamp((.18+.82*l)*(.35+.65*th)*(.86+.14*tw)*(.8+.3*r)*.92+s*s*th*.35,0.,1.)*4.;
vec3 c=mix(vec3(.118,.02,.039),vec3(.384,.071,.125),clamp(g,0.,1.));c=mix(c,vec3(.62,.133,.196),clamp(g-1.,0.,1.));c=mix(c,vec3(.808,.259,.243),clamp(g-2.,0.,1.));c=mix(c,vec3(.965,.667,.588),clamp(g-3.,0.,1.));gl_FragColor=vec4(c,1.);}`;
const breathe = () => {
  if (calm || navigator.connection?.saveData) return;
  const canvas = $('canvas', cloth);
  const gl = canvas.getContext('webgl', { alpha: false, antialias: false, powerPreference: 'low-power', failIfMajorPerformanceCaveat: true });
  if (!gl) return;
  // Without a graphics chip the processor would draw it, and the page needs that itself.
  const chip = gl.getExtension('WEBGL_debug_renderer_info');
  if (chip && /swiftshader|llvmpipe|software|basic render/i.test(gl.getParameter(chip.UNMASKED_RENDERER_WEBGL))) return;
  const program = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, 'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}'], [gl.FRAGMENT_SHADER, SHADER]]) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return;
  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const corner = gl.getAttribLocation(program, 'p');
  gl.enableVertexAttribArray(corner);
  gl.vertexAttribPointer(corner, 2, gl.FLOAT, false, 0, 0);
  const at = (name) => gl.getUniformLocation(program, name);
  const [size, time, zoom] = ['size', 'time', 'zoom'].map(at);
  const fit = () => {
    const ratio = Math.min(devicePixelRatio || 1, 1.5);
    canvas.width = Math.round(cloth.clientWidth * ratio);
    canvas.height = Math.round(cloth.clientHeight * ratio);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.uniform2f(size, canvas.width, canvas.height);
    gl.uniform1f(zoom, 1.4 / ratio);
  };
  let frame = 0;
  let last = 0;
  let passed = 0;
  let slow = 0;
  let drawn = 0;
  const draw = (now) => {
    frame = requestAnimationFrame(draw);
    const gap = now - last;
    if (gap < 30) return; // thirty pictures a second are enough for cloth
    last = now;
    if (gap < 400) {
      passed += gap / 1000;
      slow += gap > 55 ? 1 : 0;
      drawn += 1;
      // Too much for this device: the still picture takes over again.
      if (slow > 6 && slow > drawn / 4) { cancelAnimationFrame(frame); canvas.classList.remove('on'); watch.disconnect(); return; }
    }
    gl.uniform1f(time, passed);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    canvas.classList.add('on');
  };
  const watch = new IntersectionObserver(([entry]) => {
    cancelAnimationFrame(frame);
    if (entry.isIntersecting) frame = requestAnimationFrame(draw);
  });
  new ResizeObserver(fit).observe(cloth);
  watch.observe(cloth);
};
const later = window.requestIdleCallback || ((run) => setTimeout(run, 300));
if (document.readyState === 'complete') later(breathe); else addEventListener('load', () => later(breathe));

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
app.addEventListener('click', fetchApp, { once: true });
