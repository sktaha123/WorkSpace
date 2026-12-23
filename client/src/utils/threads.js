// The Goalstrand threads (landing page and sign-in), drawn by the GPU. The geometry is uploaded once and never changes: each frame only
// sends a few numbers and makes one draw call, so scrolling costs the main thread almost nothing.
// The page colour and film grain are painted here too, so the canvas is solid: a see-through canvas makes
// the browser blend the whole screen a second time, which halved the frame rate on a laptop GPU.
// Returns null where WebGL is missing; the page then shows something plain.

const VERTEX = `
precision highp float;
attribute vec4 a;            // along the thread 0..1, side -1/1, thread 0..1, goal 0..3
uniform vec2 size;
uniform float ratio, p, time, count, hang;
uniform vec4 plucks[6];      // x, y, seconds since, pull in pixels
uniform float moving;        // 0 when no pluck is left, so threads at rest cost nothing extra
uniform vec4 bars[4];        // x, y, width to fill, height
uniform vec3 loose[4];
uniform vec3 tied[4];
varying vec4 color;
varying float across, half_;
float hit[6];                // how far each pluck still moves this thread, in pixels

float ease(float t) { t = clamp(t, 0.0, 1.0); return t * t * (3.0 - 2.0 * t); }

float rest(float x, float u, float i, float g) {
  float n = x / size.x;
  float middle = hang + 0.11 * sin(n * 3.6 + g * 1.7 + time * 0.16) + 0.06 * sin(n * 7.4 - g * 2.1 - time * 0.11);
  float twist = 0.13 * sin(n * 4.6 + g * 1.35 + time * 0.13) + 0.02;
  return size.y * (middle + (u - 0.5) * 2.0 * twist) + 5.0 * sin(x * 0.012 + i * 1.9 + time * 0.4);
}

// A plucked string: it swings where it was caught, and the bend runs away along it both ways.
float ripple(float from, float w) { return cos(from * 0.037) * exp(-from * from / (w * w)); }

float swing(float x) {
  float sum = 0.0;
  for (int k = 0; k < 6; k++) {
    if (abs(hit[k]) < 0.3) continue;
    float d = x - plucks[k].x, ran = 520.0 * plucks[k].z, w = 90.0 + 70.0 * plucks[k].z;
    sum += hit[k] * (ripple(d - ran, w) + ripple(d + ran, w));
  }
  return sum;
}

float height(float x, float u, float i, float g, vec4 bar) {
  float n = x / size.x;
  float y = rest(x, u, i, g) ;
  if (moving > 0.5) y += swing(x);
  // Order arrives from the left, the way a comb runs through.
  return mix(y, bar.y + bar.w * (i + 0.5) / count, ease(p * 1.75 - n * 0.75));
}

void main() {
  int k = int(a.w + 0.5);
  vec4 bar = bars[0]; vec3 from = loose[0]; vec3 to = tied[0];
  if (k == 1) { bar = bars[1]; from = loose[1]; to = tied[1]; }
  if (k == 2) { bar = bars[2]; from = loose[2]; to = tied[2]; }
  if (k == 3) { bar = bars[3]; from = loose[3]; to = tied[3]; }
  float i = floor(a.z * (count - 1.0) + 0.5);
  float lit = 0.0;
  if (moving > 0.5) {
    for (int j = 0; j < 6; j++) {
      vec4 q = plucks[j];
      float off = rest(q.x, a.z, i, a.w) - q.y;
      float caught = exp(-off * off / 4900.0) * exp(-q.z * 1.9);
      hit[j] = 0.6 * q.w * caught * smoothstep(0.0, 0.07, q.z);
      lit += abs(q.w) > 0.0 ? caught : 0.0;
    }
  }
  float tint = ease((p - 0.35) / 0.5);
  float x = mix(mix(-30.0, bar.x, ease(p * 1.3)), mix(size.x + 30.0, bar.x + bar.z, ease((p - 0.3) / 0.7)), a.x);
  float y = height(x, a.z, i, a.w, bar);
  vec2 normal = normalize(vec2(height(x - 1.0, a.z, i, a.w, bar) - height(x + 1.0, a.z, i, a.w, bar), 2.0));

  // Widths are in device pixels, with one spare for the soft edge.
  half_ = 0.5 * ratio * mix(1.0, bar.w / count * 0.8, tint);
  across = a.y * (half_ + 1.0);
  vec2 at = vec2(x, y) + normal * across / ratio;
  float loud = mix(0.28 + 0.5 * abs(sin(i * 2.4 + a.w)), 0.78 + 0.22 * sin(i * 2.4), tint);
  color = vec4(mix(from, to, tint), min(1.0, loud + 0.45 * lit * (1.0 - tint)));
  gl_Position = vec4(at.x / size.x * 2.0 - 1.0, 1.0 - at.y / size.y * 2.0, 0.0, 1.0);
}`;

const FRAGMENT = `
precision mediump float;
varying vec4 color;
varying float across, half_;
void main() {
  float alpha = color.a * clamp(half_ + 0.5 - abs(across), 0.0, 1.0);
  gl_FragColor = vec4(color.rgb * alpha, alpha);
}`;

// One big triangle behind the threads: the page colour with film grain.
const BACK_VERTEX = 'attribute vec4 a; void main() { gl_Position = vec4(a.xy, 0.0, 1.0); }';
const BACK_FRAGMENT = `
precision mediump float;
uniform sampler2D grain;
uniform float ratio;
void main() { gl_FragColor = vec4(vec3(0.043, 0.047, 0.059) + (texture2D(grain, gl_FragCoord.xy / (256.0 * max(1.0, ratio))).r - 0.42) * 0.085, 1.0); }`;

const compile = (gl, type, source) => {
  const shader = gl.createShader(type);
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS) && !gl.isContextLost()) console.error('Thread shader:', gl.getShaderInfoLog(shader));
  return shader;
};

const link = (gl, vertex, fragment) => {
  const program = gl.createProgram();
  [compile(gl, gl.VERTEX_SHADER, vertex), compile(gl, gl.FRAGMENT_SHADER, fragment)].forEach((shader) => {
    gl.attachShader(program, shader);
    gl.deleteShader(shader); // Freed with the program.
  });
  gl.bindAttribLocation(program, 0, 'a');
  gl.linkProgram(program);
  return gl.getProgramParameter(program, gl.LINK_STATUS) ? program : null;
};

const makeGrain = (gl) => {
  const texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.LUMINANCE, 256, 256, 0, gl.LUMINANCE, gl.UNSIGNED_BYTE, Uint8Array.from({ length: 65536 }, () => 255 * Math.random() ** 1.5));
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  return texture;
};

/** One strip for every thread, joined by empty triangles so they all go in a single call. */
const geometry = (goals, count, steps) => {
  const out = [-1, -1, 0, 0, 3, -1, 0, 0, -1, 3, 0, 0]; // The background triangle comes first.
  for (let g = 0; g < goals; g += 1) {
    for (let i = 0; i < count; i += 1) {
      const u = i / (count - 1);
      for (let s = 0; s <= steps; s += 1) {
        if (s === 0) out.push(0, -1, u, g);
        out.push(s / steps, -1, u, g, s / steps, 1, u, g);
        if (s === steps) out.push(1, 1, u, g);
      }
    }
  }
  return new Float32Array(out);
};

/** `middle` is how far down the loose threads hang, as a share of the height. */
export function createThreads(canvas, tracks, goals, { middle = 0.74 } = {}) {
  const gl = canvas.getContext('webgl', { alpha: false, antialias: false, depth: false, stencil: false });
  if (!gl) return null;
  const back = link(gl, BACK_VERTEX, BACK_FRAGMENT);
  const program = link(gl, VERTEX, FRAGMENT);
  if (!back || !program) return null;
  const grain = makeGrain(gl);
  const backRatio = gl.getUniformLocation(back, 'ratio');
  gl.useProgram(program);
  const at = Object.fromEntries(['size', 'ratio', 'p', 'time', 'count', 'hang', 'plucks', 'moving', 'bars', 'loose', 'tied'].map((name) => [name, gl.getUniformLocation(program, name)]));
  const buffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 0, 0);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  gl.uniform1f(at.hang, middle);
  gl.uniform3fv(at.loose, goals.flatMap((goal) => goal.loose.map((c) => c / 255)));
  gl.uniform3fv(at.tied, goals.flatMap((goal) => goal.tied.map((c) => c / 255)));

  let count = 0;
  let vertices = 0;
  let limit = 2;
  let slow = 0;
  let last = 0;
  // The last six plucks. The oldest has nearly faded by the time its place is needed.
  const plucks = Array.from({ length: 6 }, () => ({ x: 0, y: 0, at: -100, pull: 0 }));
  const sent = new Float32Array(24);
  let next = 0;
  let hand = null;
  const threads = {
    /** Read the page layout. Only on resize, never while scrolling. */
    measure() {
      const box = canvas.getBoundingClientRect();
      const ratio = Math.min(window.devicePixelRatio || 1, limit);
      canvas.width = Math.round(box.width * ratio);
      canvas.height = Math.round(box.height * ratio);
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.uniform2f(at.size, box.width, box.height);
      gl.useProgram(back);
      gl.uniform1f(backRatio, ratio);
      gl.useProgram(program);
      gl.uniform1f(at.ratio, ratio);
      gl.uniform4fv(at.bars, tracks.flatMap((el, i) => {
        const r = el.getBoundingClientRect();
        return [r.left - box.left, r.top - box.top, (r.width * goals[i].pct) / 100, r.height];
      }));
      const wanted = box.width < 700 ? 17 : 27;
      if (wanted !== count) {
        count = wanted;
        const data = geometry(goals.length, count, box.width < 700 ? 64 : 128);
        vertices = data.length / 4 - 3;
        gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
        gl.uniform1f(at.count, count);
      }
    },
    pluck(x, y, pull) {
      plucks[next] = { x, y, at: last, pull };
      next = (next + 1) % plucks.length;
    },
    /** A pointer crossing the threads plucks them, harder the faster it goes up or down. */
    stroke(x, y) {
      if (!hand || last - hand.at > 0.6) { hand = { x, y, at: last }; return; }
      const gap = last - hand.at;
      const dy = y - hand.y;
      if (gap < 0.24 || Math.hypot(x - hand.x, dy) < 36) return;
      const pull = Math.max(-46, Math.min(46, (dy / gap) * 0.09));
      threads.pluck(x, y, Math.abs(pull) < 20 ? (pull < 0 ? -20 : 20) : pull);
      hand = { x, y, at: last };
    },
    draw(time, { p }) {
      // A device that keeps missing frames gets a slightly softer picture instead of a jerky one.
      const gap = time - last;
      last = time;
      if (gap > 0.021 && gap < 0.2) slow += 1; else slow = Math.max(0, slow - 0.5);
      if (slow > 14 && limit > 1) { limit = Math.max(1, Math.min(limit, window.devicePixelRatio || 1) - 0.35); slow = 0; threads.measure(); }

      gl.useProgram(back);
      gl.disable(gl.BLEND);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.useProgram(program);
      gl.enable(gl.BLEND);
      gl.uniform1f(at.time, time);
      gl.uniform1f(at.p, p);
      plucks.forEach((q, k) => sent.set([q.x, q.y, Math.min(100, Math.max(0, time - q.at)), q.pull], k * 4));
      gl.uniform4fv(at.plucks, sent);
      gl.uniform1f(at.moving, plucks.some((q) => time - q.at < 2.6) ? 1 : 0);
      gl.drawArrays(gl.TRIANGLE_STRIP, 3, vertices);
    },
    destroy() {
      gl.deleteProgram(back);
      gl.deleteProgram(program);
      gl.deleteTexture(grain);
      gl.deleteBuffer(buffer);
    },
  };
  threads.measure(); // The first draw needs the geometry in place.
  return threads;
}
