// The lens cursor: a small glass bead the learner carries, lit by the same two
// lamps as the stage. It is a ray-marched solid, so the bead opening into a ring
// is one shape changing, not two pictures swapping.
//
// It only ever decorates. The exact pointer position is always marked by a dot,
// the system cursor stays in place over text, form fields and anything disabled,
// and the whole thing stands down for touch, reduced motion, high contrast, a
// missing WebGL2 or the "System" pointer setting.

export const CURSOR = {
  size: 112, // px square the lens is drawn in
  bead: 0.15, // resting radius, as a share of half that square
  ring: 0.36, // ring radius over a control
  ringWide: 0.46, // over a device on the stage
  spring: 520, // stiffness of the follow; damping is set just under critical
  damping: 38,
  stretch: 0.00016, // how far speed stretches the bead
  trail: true, // short streak behind fast movement
  pulse: true, // ring on click
  magnet: 5, // px a primary button may lean towards the pointer
  idleMs: 1400, // settle, then stop drawing
};

const SYSTEM = 'input:not([type=radio]):not([type=checkbox]):not([type=submit]):not([type=button]), textarea, select, option, [contenteditable], iframe, [disabled], [aria-disabled=true], .obs, code, [data-cursor=system]';
const ACTIVE = 'a[href], button, label, summary, [role=button], [role=switch], [role=tab], input[type=radio], input[type=checkbox]';

const VS = `#version 300 es
layout(location=0) in vec2 a; out vec2 q; void main(){ q = a; gl_Position = vec4(a, 0., 1.); }`;
const FS = `#version 300 es
precision highp float;
in vec2 q; out vec4 o;
uniform vec2 uOff, uVel; uniform vec3 uShape; // ring radius, tube radius, press
uniform vec3 uTilt;                            // rx, ry, unused
uniform float uPaper, uWarm, uShow, uPulse, uPx; uniform vec2 uTrail[6]; uniform float uFast;
mat3 rot(vec2 t){ float a = cos(t.x), b = sin(t.x), c = cos(t.y), d = sin(t.y); return mat3(1,0,0, 0,a,b, 0,-b,a) * mat3(c,0,-d, 0,1,0, d,0,c); }
float map(vec3 p){
  float v = length(uVel);
  if (v > .001) { vec2 n = uVel / v; float s = dot(p.xy, n); p.xy -= n * s; p.xy *= 1. + v * .6; p.xy += n * s / (1. + v); }
  p = rot(uTilt.xy) * p;
  return length(vec2(length(p.xy) - uShape.x, p.z)) - uShape.y;
}
vec3 lamp(vec3 d, vec3 col, vec3 dir, float tight){ return col * pow(max(dot(d, normalize(dir)), 0.), tight); }
void main(){
  vec4 c = vec4(0.);
  vec3 day = vec3(.46, .74, 1.), tung = vec3(1., .55, .2);
  vec3 mine = mix(day, tung, uWarm);
  // streak
  if (uFast > .01) {
    float t = 0.;
    for (int i = 0; i < 5; i++) {
      vec2 a = uTrail[i], b = uTrail[i + 1], pa = q - a, ba = b - a;
      float h = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-5), 0., 1.);
      float w = .07 * (1. - (float(i) + h) / 5.);
      t = max(t, smoothstep(w, 0., length(pa - ba * h)) * (1. - (float(i) + h) / 5.));
    }
    float k = t * uFast * .34;
    c = vec4(mix(mine, mine * .45, uPaper) * k, k * uPaper);
  }
  // soft shadow on paper
  if (uPaper > 0.) {
    float s = abs(length(q - uOff - vec2(.03, -.07)) - uShape.x) - uShape.y;
    float k = smoothstep(.13, -.06, s) * .20 * uPaper;
    c += vec4(0., 0., 0., k) * (1. - c.a);
  }
  // the glass
  vec3 ro = vec3(q - uOff, 2.), rd = vec3(0., 0., -1.);
  float t = 1.2, d = 1.; float near = 9.;
  for (int i = 0; i < 26; i++) { d = map(ro + rd * t); near = min(near, d); if (d < .0015 || t > 3.) break; t += d * .85; }
  float cover = smoothstep(uPx * 1.2, -uPx * .2, near);
  if (cover > 0.) {
    vec3 p = ro + rd * min(t, 2.6); vec2 e = vec2(.004, 0.);
    vec3 n = normalize(vec3(map(p + e.xyy) - map(p - e.xyy), map(p + e.yxy) - map(p - e.yxy), map(p + e.yyx) - map(p - e.yyx)));
    float f = pow(1. - clamp(n.z, 0., 1.), 2.2);
    vec3 r = reflect(rd, n), k = refract(rd, n, .72);
    vec3 g = lamp(r, vec3(1.), vec3(-.45, .8, .55), 46.) * 2.4 + lamp(r, mine, vec3(.75, -.35, .5), 9.) * .8;
    g += lamp(k, mine, vec3(.3, -.55, -1.), 12.) * .9;   // light gathered at the far side
    g += mix(vec3(.55, .62, .7), vec3(.03, .05, .07), uPaper) * f * .9;
    g += mine * .10;
    float a = mix(.16, .34, uPaper) + f * .74;
    vec3 ink = mix(g, g * .9 + vec3(.02, .03, .05) * (1. - f), uPaper);
    float al = clamp(a + max(g.r, max(g.g, g.b)) * .35, 0., 1.) * cover;
    c = vec4(ink * cover, 0.) + c * (1. - al) + vec4(0., 0., 0., al);
  }
  // click ring
  if (uPulse > 0. && uPulse < 1.) {
    float w = abs(length(q) - (.14 + uPulse * .72));
    float k = smoothstep(.035, 0., w) * (1. - uPulse) * (1. - uPulse);
    vec3 col = mix(mine, mine * .4, uPaper);
    c = vec4(col * k, k * mix(.35, 1., uPaper)) + c * (1. - k * .6);
  }
  // the dot is where the click lands; its rim keeps it visible on any colour
  vec3 core = mix(vec3(1.), vec3(.06, .08, .1), uPaper);
  float rim = smoothstep(uPx * 1.1, -uPx * .6, length(q) - .066) * .8;
  c = mix(c, vec4(1. - core, 1.), rim);
  float dotA = smoothstep(uPx * 1.1, -uPx * .6, length(q) - .042);
  c = mix(c, vec4(core, 1.), dotA);
  o = c * uShow;
}`;

export function createCursor({ allowed = () => true } = {}) {
  if (typeof matchMedia !== 'function' || typeof WebGL2RenderingContext === 'undefined') return null;
  const fine = matchMedia('(hover: hover) and (pointer: fine)');
  const contrast = matchMedia('(prefers-contrast: more), (forced-colors: active)');
  const canvas = document.createElement('canvas');
  canvas.className = 'lens';
  canvas.setAttribute('aria-hidden', 'true');
  const gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false });
  if (!gl) return null;
  const prog = gl.createProgram();
  for (const [type, src] of [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, FS]]) {
    const s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    gl.attachShader(prog, s);
  }
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) { console.warn('Lens cursor unavailable:', gl.getProgramInfoLog(prog)); return null; }
  gl.useProgram(prog);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  const U = {};
  for (const n of ['uOff', 'uVel', 'uShape', 'uTilt', 'uPaper', 'uWarm', 'uShow', 'uPulse', 'uPx', 'uTrail', 'uFast']) U[n] = gl.getUniformLocation(prog, n);
  document.body.append(canvas);

  const HALF = CURSOR.size / 2;
  const root = document.documentElement;
  const mouse = { x: -99, y: -99, seen: false, inside: false, down: false };
  const bead = { x: 0, y: 0, vx: 0, vy: 0 };
  // every eased value: current, target
  const ease = { ring: [0, 0], tube: [CURSOR.bead, CURSOR.bead], paper: [0, 0], warm: [0, 0], show: [0, 0], press: [0, 0], fast: [0, 0] };
  const trail = new Float32Array(12);
  const history = Array.from({ length: 6 }, () => [0, 0]); // fixed pool, reused
  let warm = 0;
  let pulse = -1;
  let raf = 0;
  let prev = 0;
  let last = 0;
  let mode = 'idle';
  let magnet = null;
  let lost = false;
  let ratio = 0;

  const on = () => !lost && fine.matches && !contrast.matches && allowed();

  function scale() {
    const r = Math.min(2, devicePixelRatio || 1);
    if (r === ratio) return;
    ratio = r;
    canvas.width = Math.round(CURSOR.size * r);
    canvas.height = canvas.width;
    gl.viewport(0, 0, canvas.width, canvas.height);
  }

  function read(target) {
    const t = target && target.closest ? target : null;
    if (!t) return;
    const system = t.closest(SYSTEM) && !t.closest('[data-cursor=lens]');
    const hit = t.closest('[data-cursor]') || t.closest(ACTIVE);
    const kind = system ? 'system' : hit ? hit.getAttribute('data-cursor') || 'control' : 'idle';
    mode = kind;
    ease.paper[1] = t.closest('[data-surface=paper]') ? 1 : 0;
    ease.warm[1] = t.closest('[data-light=coach]') ? 1 : warm;
    const ring = kind === 'device' ? CURSOR.ringWide : kind === 'control' ? CURSOR.ring : 0;
    ease.ring[1] = ring;
    ease.tube[1] = ring ? 0.05 : CURSOR.bead;
    visible();
    grab(CURSOR.magnet ? t.closest('[data-magnet]:not([disabled])') : null);
  }
  function visible() {
    const show = on() && mouse.inside && mouse.seen && mode !== 'system';
    ease.show[1] = show ? 1 : 0;
    root.classList.toggle('lens-on', on() && mouse.seen && mouse.inside);
    wake();
  }
  // Primary buttons lean a few pixels towards the pointer. The hit area moves
  // with them, so a click that looks right is right.
  function grab(el) {
    if (magnet && magnet.el !== el) { magnet.el.style.translate = ''; magnet = null; }
    if (el && !magnet && on()) { const b = el.getBoundingClientRect(); magnet = { el, cx: b.left + b.width / 2, cy: b.top + b.height / 2, w: b.width, h: b.height }; }
  }
  function lean() {
    if (!magnet) return;
    const m = CURSOR.magnet;
    const c = (v) => Math.max(-1, Math.min(1, v));
    magnet.el.style.translate = `${(c((mouse.x - magnet.cx) / (magnet.w / 2)) * m).toFixed(1)}px ${(c((mouse.y - magnet.cy) / (magnet.h / 2)) * m * 0.6).toFixed(1)}px`;
  }

  function wake() { last = performance.now(); if (!raf && !document.hidden) { prev = 0; raf = requestAnimationFrame(tick); } }
  function tick(now) {
    raf = 0;
    const dt = prev ? Math.min(0.032, (now - prev) / 1000) : 0.008;
    prev = now;
    // two half steps keep the spring stable at low frame rates
    for (let i = 0; i < 2; i += 1) {
      const h = dt / 2;
      bead.vx += ((mouse.x - bead.x) * CURSOR.spring - bead.vx * CURSOR.damping) * h;
      bead.vy += ((mouse.y - bead.y) * CURSOR.spring - bead.vy * CURSOR.damping) * h;
      bead.x += bead.vx * h;
      bead.y += bead.vy * h;
    }
    // never let it wander out of its own picture, however fast the hand
    const gap = Math.hypot(mouse.x - bead.x, mouse.y - bead.y);
    const reach = HALF * 0.42;
    if (gap > reach) { bead.x = mouse.x + ((bead.x - mouse.x) / gap) * reach; bead.y = mouse.y + ((bead.y - mouse.y) / gap) * reach; }
    const speed = Math.hypot(bead.vx, bead.vy);
    ease.fast[1] = CURSOR.trail && mode === 'idle' ? Math.min(1, Math.max(0, speed - 500) / 1600) : 0;
    ease.press[1] = mouse.down ? 1 : 0;
    let busy = speed > 4 || gap > 0.3;
    for (const [k, e] of Object.entries(ease)) {
      const d = e[1] - e[0];
      e[0] += d * (1 - Math.exp(-dt / (k === 'show' ? 0.05 : k === 'warm' ? 0.22 : 0.075)));
      if (Math.abs(d) > 0.002) busy = true; else e[0] = e[1];
    }
    if (pulse >= 0) { pulse += dt / 0.5; busy = true; if (pulse >= 1) pulse = -1; }

    history.unshift(history.pop());
    history[0][0] = bead.x;
    history[0][1] = bead.y;
    for (let i = 0; i < 6; i += 1) { trail[i * 2] = (history[i][0] - mouse.x) / HALF; trail[i * 2 + 1] = -(history[i][1] - mouse.y) / HALF; }

    scale();
    canvas.style.transform = `translate3d(${mouse.x - HALF}px, ${mouse.y - HALF}px, 0)`;
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    if (ease.show[0] > 0.003) {
      const p = ease.press[0];
      gl.uniform2f(U.uOff, (bead.x - mouse.x) / HALF, -(bead.y - mouse.y) / HALF);
      gl.uniform2f(U.uVel, bead.vx * CURSOR.stretch, -bead.vy * CURSOR.stretch);
      gl.uniform3f(U.uShape, ease.ring[0] * (1 - p * 0.28), ease.tube[0] * (1 + p * 0.12), p);
      gl.uniform3f(U.uTilt, Math.max(-0.9, Math.min(0.9, bead.vy * 0.0011)), Math.max(-0.9, Math.min(0.9, bead.vx * 0.0011)), 0);
      gl.uniform1f(U.uPaper, ease.paper[0]);
      gl.uniform1f(U.uWarm, ease.warm[0]);
      gl.uniform1f(U.uShow, ease.show[0]);
      gl.uniform1f(U.uPulse, pulse);
      gl.uniform1f(U.uPx, 2 / canvas.width);
      gl.uniform2fv(U.uTrail, trail);
      gl.uniform1f(U.uFast, ease.fast[0]);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }
    if (busy || now - last < CURSOR.idleMs * 0.2) raf = requestAnimationFrame(tick); // otherwise stop until the hand moves
  }

  const listen = (t, e, f) => t.addEventListener(e, f, { passive: true });
  listen(window, 'pointermove', (e) => {
    if (e.pointerType === 'touch') { mouse.seen = false; visible(); return; }
    mouse.x = e.clientX;
    mouse.y = e.clientY;
    if (!mouse.seen || !mouse.inside) {
      mouse.seen = true;
      mouse.inside = true;
      bead.x = mouse.x;
      bead.y = mouse.y;
      bead.vx = 0;
      bead.vy = 0;
      for (const h of history) { h[0] = mouse.x; h[1] = mouse.y; }
      read(e.target);
    }
    lean();
    wake();
  });
  listen(document, 'pointerover', (e) => { if (e.pointerType !== 'touch') read(e.target); });
  listen(window, 'pointerdown', (e) => { if (e.pointerType === 'touch') return; mouse.down = true; if (CURSOR.pulse && ease.show[1]) pulse = 0; wake(); });
  listen(window, 'pointerup', () => { mouse.down = false; wake(); });
  listen(window, 'pointercancel', () => { mouse.down = false; wake(); });
  listen(root, 'pointerleave', () => { mouse.inside = false; grab(null); visible(); });
  listen(window, 'blur', () => { mouse.down = false; wake(); });
  listen(document, 'visibilitychange', () => { if (document.hidden && raf) { cancelAnimationFrame(raf); raf = 0; } else if (!document.hidden) wake(); });
  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); lost = true; visible(); });
  fine.addEventListener('change', visible);
  contrast.addEventListener('change', visible);

  return {
    // Which lamp the glass picks up: the learner's own, or the coach's.
    setWarm(v) { warm = v ? 1 : 0; ease.warm[1] = warm; wake(); },
    // Content under a still pointer can change (a new view). Look again.
    refresh() { grab(null); if (mouse.seen && mouse.inside) read(document.elementFromPoint(mouse.x, mouse.y)); else visible(); },
    active: on,
  };
}
