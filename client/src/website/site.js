// What works on the website: the copy of the app, the steps of the job, the photos, and the cloth. The page can be read
// without this file.
const $ = (selector, inside = document) => inside.querySelector(selector);
const all = (selector, inside = document) => [...inside.querySelectorAll(selector)];
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
document.documentElement.classList.add('running');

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
  answer.textContent = yes ? `Approved. ${paper.dataset.client} can see it now.` : 'Sent back. The task is open again.';
  picks[n].parentNode.hidden = true;
  const waiting = $('#waiting');
  waiting.textContent = papers.length - decided;
  waiting.hidden = decided === papers.length;
  // A finished café is one more finished space, so the company's goal moves.
  if (yes && n === 0) {
    const goal = $('[data-count]', app);
    goal.dataset.count = 9;
    $('.hint').textContent = 'Open Goals: the finished café moved the first bar past today’s line.';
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
    addTask('Show the desk to Lotus Dental', 'Today, from the chat');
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

/* The customer's answer */
$('#fine').addEventListener('click', () => {
  $('.fine').hidden = true;
  $('.thanks').textContent = 'Thank you. Nila Studio knows.';
});

/* Before and after */
const compare = $('.compare');
const range = $('input', compare);
const move = (value) => compare.style.setProperty('--at', value);
let touched = calm;
range.addEventListener('input', () => { touched = true; move(range.value); });
// It moves once by itself, so everyone sees that it can be moved.
const sweep = () => {
  const start = performance.now();
  const step = (now) => {
    if (touched) return;
    const t = Math.min(1, (now - start) / 2600);
    const value = t < 1 ? 6 + 66 * (1 - (1 - t) ** 3) : 72;
    move(value);
    range.value = value;
    if (t < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
};

/* What is reached: the step plays, and the line beside the job fills. */
const steps = $('.steps');
const reached = new IntersectionObserver((entries) => entries.forEach((entry) => {
  if (!entry.isIntersecting) return;
  reached.unobserve(entry.target);
  entry.target.closest('li').classList.add('on');
  if (entry.target === compare) sweep();
}), { threshold: 0.35 });
all('.panel', steps).forEach((panel) => reached.observe(panel));

const cloth = $('.stage .cloth');
let asked = false;
const look = () => {
  asked = false;
  $('.top').classList.toggle('down', scrollY > 8);
  const box = steps.getBoundingClientRect();
  if (box.top < innerHeight && box.bottom > 0) steps.style.setProperty('--read', Math.min(1, Math.max(0, (innerHeight * 0.62 - box.top) / box.height)).toFixed(4));
};
addEventListener('scroll', () => { if (!asked) { asked = true; requestAnimationFrame(look); } }, { passive: true });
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
