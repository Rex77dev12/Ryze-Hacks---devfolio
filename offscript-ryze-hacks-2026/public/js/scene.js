// Network twin: a small WebGL renderer for the scenario's network.
// Everything it draws comes from the public scenario (devices, links,
// addresses) and from real check results (the hops a ping or lookup took).
// No library, no assets: geometry is generated here. It renders only while
// something is moving, and the page works without it (2D diagram + device list).
import { layout } from './layout.js';

// ---------- small matrix kit (column-major, like WebGL) ----------
function perspective(fovy, aspect, near, far) {
  const f = 1 / Math.tan(fovy / 2);
  const nf = 1 / (near - far);
  return [f / aspect, 0, 0, 0, 0, f, 0, 0, 0, 0, (far + near) * nf, -1, 0, 0, 2 * far * near * nf, 0];
}
function lookAt(e, c, up) {
  let zx = e[0] - c[0], zy = e[1] - c[1], zz = e[2] - c[2];
  let l = Math.hypot(zx, zy, zz); zx /= l; zy /= l; zz /= l;
  let xx = up[1] * zz - up[2] * zy, xy = up[2] * zx - up[0] * zz, xz = up[0] * zy - up[1] * zx;
  l = Math.hypot(xx, xy, xz); xx /= l; xy /= l; xz /= l;
  const yx = zy * xz - zz * xy, yy = zz * xx - zx * xz, yz = zx * xy - zy * xx;
  return [xx, yx, zx, 0, xy, yy, zy, 0, xz, yz, zz, 0,
    -(xx * e[0] + xy * e[1] + xz * e[2]), -(yx * e[0] + yy * e[1] + yz * e[2]), -(zx * e[0] + zy * e[1] + zz * e[2]), 1];
}
function mul(a, b) {
  const o = new Array(16);
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
    o[j * 4 + i] = a[i] * b[j * 4] + a[4 + i] * b[j * 4 + 1] + a[8 + i] * b[j * 4 + 2] + a[12 + i] * b[j * 4 + 3];
  }
  return o;
}
// translate * rotateY * scale
function model(tx, ty, tz, ry, sx, sy, sz) {
  const c = Math.cos(ry), s = Math.sin(ry);
  return [c * sx, 0, -s * sx, 0, 0, sy, 0, 0, s * sz, 0, c * sz, 0, tx, ty, tz, 1];
}
function project(m, p, w, h) {
  const x = m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12];
  const y = m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13];
  const ww = m[3] * p[0] + m[7] * p[1] + m[11] * p[2] + m[15];
  return { x: (x / ww * 0.5 + 0.5) * w, y: (1 - (y / ww * 0.5 + 0.5)) * h, behind: ww <= 0 };
}

// ---------- procedural geometry (position xyz + normal xyz) ----------
function prism(n, offset) {
  const v = [];
  const pt = (i) => [Math.cos(offset + (i / n) * Math.PI * 2), Math.sin(offset + (i / n) * Math.PI * 2)];
  for (let i = 0; i < n; i++) {
    const [ax, az] = pt(i), [bx, bz] = pt(i + 1);
    const mx = (ax + bx) / 2, mz = (az + bz) / 2, ml = Math.hypot(mx, mz);
    const nx = mx / ml, nz = mz / ml;
    v.push(ax, 0, az, nx, 0, nz, bx, 0, bz, nx, 0, nz, bx, 1, bz, nx, 0, nz);
    v.push(ax, 0, az, nx, 0, nz, bx, 1, bz, nx, 0, nz, ax, 1, az, nx, 0, nz);
    v.push(0, 1, 0, 0, 1, 0, bx, 1, bz, 0, 1, 0, ax, 1, az, 0, 1, 0);
  }
  return new Float32Array(v);
}
const quad = new Float32Array([
  -0.5, 0, -0.5, 0, 1, 0, 0.5, 0, 0.5, 0, 1, 0, 0.5, 0, -0.5, 0, 1, 0,
  -0.5, 0, -0.5, 0, 1, 0, -0.5, 0, 0.5, 0, 1, 0, 0.5, 0, 0.5, 0, 1, 0,
]);

const VS = `
attribute vec3 aPos; attribute vec3 aNorm;
uniform mat4 uVP; uniform mat4 uModel;
varying vec3 vN; varying vec3 vW; varying vec2 vLocal;
void main() {
  vec4 w = uModel * vec4(aPos, 1.0);
  vW = w.xyz; vLocal = aPos.xz;
  vN = normalize(mat3(uModel[0].xyz, uModel[1].xyz, uModel[2].xyz) * aNorm);
  gl_Position = uVP * w;
}`;
const FS_LIT = `
precision mediump float;
varying vec3 vN; varying vec3 vW;
uniform vec3 uColor; uniform vec3 uCam; uniform vec3 uBg; uniform float uGlow; uniform float uAlpha;
void main() {
  vec3 n = normalize(vN);
  vec3 L = normalize(vec3(-0.45, 0.85, 0.35));
  float diff = max(dot(n, L), 0.0);
  vec3 hemi = mix(vec3(0.10, 0.11, 0.12), vec3(0.34, 0.36, 0.37), n.y * 0.5 + 0.5);
  vec3 V = normalize(uCam - vW);
  float rim = pow(1.0 - max(dot(n, V), 0.0), 3.0);
  vec3 H = normalize(L + V);
  float spec = pow(max(dot(n, H), 0.0), 40.0) * 0.35;
  vec3 c = uColor * (hemi + diff * 0.85) + spec + rim * 0.18 * uColor + uColor * uGlow;
  float fog = smoothstep(9.0, 22.0, length(vW.xz));
  gl_FragColor = vec4(mix(c, uBg, fog), uAlpha);
}`;
// Decals on the floor: 0 floor grid, 1 soft contact shadow, 2 ring, 3 flat fill.
const FS_FLAT = `
precision mediump float;
varying vec2 vLocal; varying vec3 vW;
uniform int uMode; uniform vec3 uColor; uniform float uAlpha; uniform float uWidth; uniform vec3 uBg;
void main() {
  float r = length(vLocal) * 2.0;
  if (uMode == 0) {
    vec2 g = abs(fract(vW.xz) - 0.5);
    float line = 1.0 - smoothstep(0.47, 0.5, max(g.x, g.y));
    float fade = 1.0 - smoothstep(4.0, 16.0, length(vW.xz));
    vec3 c = mix(uBg, uColor, line * 0.55 * fade);
    gl_FragColor = vec4(c, 1.0);
  } else if (uMode == 1) {
    gl_FragColor = vec4(0.0, 0.0, 0.0, (1.0 - smoothstep(0.15, 1.0, r)) * uAlpha);
  } else if (uMode == 2) {
    float band = 1.0 - smoothstep(0.0, uWidth, abs(r - 0.9));
    gl_FragColor = vec4(uColor, band * uAlpha);
  } else {
    gl_FragColor = vec4(uColor, uAlpha);
  }
}`;

// Colours mirror the CSS tokens in styles.css.
const C = {
  bg: [0.059, 0.071, 0.078],
  grid: [0.20, 0.23, 0.24],
  plate: [0.105, 0.125, 0.135],
  device: [0.62, 0.65, 0.66],
  client: [0.80, 0.82, 0.80],
  link: [0.30, 0.34, 0.35],
  ok: [0.37, 0.82, 0.71],
  bad: [1.0, 0.42, 0.35],
  coach: [0.94, 0.65, 0.29],
};
const ROLE_SHAPE = {
  client: { geo: 'box', w: 0.95, d: 0.62, h: 0.16 },
  router: { geo: 'oct', w: 0.62, d: 0.62, h: 0.34 },
  server: { geo: 'box', w: 0.62, d: 0.62, h: 1.05 },
  printer: { geo: 'box', w: 0.9, d: 0.6, h: 0.42 },
};
const SCALE = 1 / 62; // diagram units to world units

const ease = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : 1 - Math.pow(1 - t, 3));
const lerp = (a, b, t) => a + (b - a) * t;
const mix3 = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];

export function webglAvailable() {
  if (typeof WebGLRenderingContext === 'undefined') return false;
  try {
    const c = document.createElement('canvas');
    return !!(c.getContext && (c.getContext('webgl') || c.getContext('experimental-webgl')));
  } catch {
    return false;
  }
}

export function createScene(host, { onSelect = () => {}, onLost = () => {}, reducedMotion = () => false } = {}) {
  const canvas = document.createElement('canvas');
  canvas.className = 'scene-canvas';
  canvas.setAttribute('aria-hidden', 'true');
  const gl = canvas.getContext('webgl', { antialias: true, alpha: false, premultipliedAlpha: false, powerPreference: 'low-power' });
  if (!gl) return null;
  const labels = document.createElement('div');
  labels.className = 'scene-labels';
  labels.setAttribute('aria-hidden', 'true');
  host.append(canvas, labels);

  // --- GL setup ---
  function compile(type, src) {
    const s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
    return s;
  }
  function program(fs) {
    const p = gl.createProgram();
    gl.attachShader(p, compile(gl.VERTEX_SHADER, VS));
    gl.attachShader(p, compile(gl.FRAGMENT_SHADER, fs));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    const u = {};
    const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < n; i++) { const name = gl.getActiveUniform(p, i).name; u[name] = gl.getUniformLocation(p, name); }
    return { p, u, aPos: gl.getAttribLocation(p, 'aPos'), aNorm: gl.getAttribLocation(p, 'aNorm') };
  }
  let lit, flat;
  try {
    lit = program(FS_LIT);
    flat = program(FS_FLAT);
  } catch {
    canvas.remove();
    labels.remove();
    return null;
  }
  const buffers = {};
  function mesh(name, data) {
    const b = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, b);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    buffers[name] = { b, count: data.length / 6 };
  }
  mesh('box', prism(4, Math.PI / 4));
  mesh('oct', prism(8, Math.PI / 8));
  mesh('quad', quad);
  const BOX_FIX = Math.SQRT2; // a 4-gon of radius 1 is sqrt(2)/2 wide each side

  let prog = null;
  function use(pr) {
    if (prog === pr) return;
    prog = pr;
    gl.useProgram(pr.p);
  }
  function draw(name, m, set) {
    const mb = buffers[name];
    gl.bindBuffer(gl.ARRAY_BUFFER, mb.b);
    gl.enableVertexAttribArray(prog.aPos);
    gl.vertexAttribPointer(prog.aPos, 3, gl.FLOAT, false, 24, 0);
    if (prog.aNorm >= 0) {
      gl.enableVertexAttribArray(prog.aNorm);
      gl.vertexAttribPointer(prog.aNorm, 3, gl.FLOAT, false, 24, 12);
    }
    gl.uniformMatrix4fv(prog.u.uModel, false, m);
    set();
    gl.drawArrays(gl.TRIANGLES, 0, mb.count);
  }

  // --- world state ---
  const st = {
    sc: null, nodes: [], edges: [], plates: [], center: [0, 0], extent: 4,
    selected: null, hover: null, coach: 0, coachTarget: 0,
    yaw: -0.35, yawTarget: -0.35, pitch: 0.92, dist: 11, distTarget: 11,
    edgeState: {}, nodeBad: {}, packets: [], pulses: [], anims: [],
    w: 1, h: 1, dpr: 1, vp: null, cam: [0, 0, 0], raf: 0, lost: false, disposed: false,
    slowFrames: 0, last: 0,
  };

  function buildWorld(sc, rise = 1) {
    const L = layout(sc);
    const cx = L.W / 2, cy = L.H / 2;
    const nodes = sc.nodes.map((n) => {
      const p = L.pos[n.id];
      const shape = ROLE_SHAPE[n.role] || ROLE_SHAPE.server;
      return {
        id: n.id, label: n.label, role: n.role, ip: n.addresses.join(' · '), col: L.col[n.id], isClient: n.id === sc.clientId,
        x: (p.x - cx) * SCALE * 1.15, z: (p.y - cy) * SCALE * 1.45, shape, rise,
      };
    });
    const byId = Object.fromEntries(nodes.map((n) => [n.id, n]));
    const edges = sc.edges.filter((e) => byId[e.from] && byId[e.to]).map((e) => ({ a: byId[e.from], b: byId[e.to], key: `${e.from}|${e.to}` }));
    const span = (L.H - 40) * SCALE * 1.45;
    const plates = [
      { x: (L.xs[0] - cx) * SCALE * 1.15, w: 3.1, d: span, label: `your network ${L.home}` },
      { x: (L.xs[2] - cx) * SCALE * 1.15, w: 3.1, d: span, label: L.remote ? `remote ${L.remote}` : 'remote network' },
    ].filter((p, i) => L.counts[i === 0 ? 0 : 2] > 0);
    const xs = nodes.map((n) => Math.abs(n.x)), zs = nodes.map((n) => Math.abs(n.z));
    const extent = Math.max(3.5, ...xs, ...zs.map((z) => z * 1.3)) + 1.2;
    return { nodes, edges, plates, extent, byId };
  }

  function setWorld(w) {
    st.nodes = w.nodes; st.edges = w.edges; st.plates = w.plates; st.byId = w.byId;
    st.extent = w.extent;
    st.distTarget = w.extent * 1.95 + 4;
    if (!st.sc) st.dist = st.distTarget;
    labels.replaceChildren(...w.nodes.map((n) => {
      const d = document.createElement('div');
      d.className = `scene-label${n.isClient ? ' client' : ''}`;
      d.dataset.id = n.id;
      const a = document.createElement('strong');
      a.textContent = n.label;
      const b = document.createElement('span');
      b.textContent = n.ip;
      d.append(a, b);
      n.el = d;
      return d;
    }), ...w.plates.map((p) => {
      const d = document.createElement('div');
      d.className = 'scene-plate-label';
      d.textContent = p.label;
      p.el = d;
      return d;
    }));
  }

  // --- camera and sizing ---
  function resize() {
    const r = host.getBoundingClientRect();
    st.w = Math.max(1, r.width); st.h = Math.max(1, r.height);
    const want = Math.min(window.devicePixelRatio || 1, st.slowFrames > 20 ? 1 : 2);
    st.dpr = want;
    canvas.width = Math.round(st.w * want);
    canvas.height = Math.round(st.h * want);
    canvas.style.width = `${st.w}px`;
    canvas.style.height = `${st.h}px`;
    invalidate();
  }
  const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(resize) : null;
  if (ro) ro.observe(host); else window.addEventListener('resize', resize);

  function camera() {
    const narrow = st.w < 560 ? 1.35 : 1;
    const d = st.dist * narrow;
    const eye = [Math.sin(st.yaw) * Math.cos(st.pitch) * d, Math.sin(st.pitch) * d, Math.cos(st.yaw) * Math.cos(st.pitch) * d];
    st.cam = eye;
    st.vp = mul(perspective(0.62, st.w / st.h, 0.5, 80), lookAt(eye, [0, 0.2, 0], [0, 1, 0]));
  }

  // --- frame ---
  function frame(now) {
    st.raf = 0;
    if (st.disposed || st.lost) return;
    const dt = st.last ? Math.min(64, now - st.last) : 16;
    st.last = now;
    if (dt > 30) st.slowFrames++; else st.slowFrames = Math.max(0, st.slowFrames - 1);
    if (st.slowFrames === 21) resize();
    const k = reducedMotion() ? 1 : 1 - Math.pow(0.0015, dt / 1000);
    st.yaw = lerp(st.yaw, st.yawTarget, k);
    st.dist = lerp(st.dist, st.distTarget, k);
    st.coach = lerp(st.coach, st.coachTarget, reducedMotion() ? 1 : Math.min(1, dt / 260));
    let busy = Math.abs(st.yaw - st.yawTarget) > 0.001 || Math.abs(st.dist - st.distTarget) > 0.01 || Math.abs(st.coach - st.coachTarget) > 0.005;
    st.anims = st.anims.filter((a) => {
      const t = (now - a.start) / a.dur;
      a.step(Math.min(1, Math.max(0, t)));
      if (t >= 1) { if (a.done) a.done(); return false; }
      busy = true;
      return true;
    });
    st.pulses = st.pulses.filter((p) => now - p.start < p.dur);
    if (st.pulses.length || st.packets.length) busy = true;
    render(now);
    if (busy) st.raf = requestAnimationFrame(frame);
    else st.last = 0;
  }
  function invalidate() {
    if (!st.raf && !st.disposed) st.raf = requestAnimationFrame(frame);
  }

  function render(now) {
    camera();
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clearColor(C.bg[0], C.bg[1], C.bg[2], 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST);
    gl.disable(gl.CULL_FACE);
    gl.disable(gl.BLEND);
    prog = null;

    // floor
    use(flat);
    gl.uniformMatrix4fv(flat.u.uVP, false, st.vp);
    gl.uniform3fv(flat.u.uBg, C.bg);
    draw('quad', model(0, -0.002, 0, 0, 60, 1, 60), () => { gl.uniform1i(flat.u.uMode, 0); gl.uniform3fv(flat.u.uColor, C.grid); });

    use(lit);
    gl.uniformMatrix4fv(lit.u.uVP, false, st.vp);
    gl.uniform3fv(lit.u.uCam, st.cam);
    gl.uniform3fv(lit.u.uBg, C.bg);
    gl.uniform1f(lit.u.uAlpha, 1);
    const fix = BOX_FIX;
    for (const p of st.plates) {
      draw('box', model(p.x, -0.07, 0, 0, (p.w / 2) * fix, 0.07, (p.d / 2) * fix), () => { gl.uniform3fv(lit.u.uColor, C.plate); gl.uniform1f(lit.u.uGlow, 0); });
    }
    // links as low cables
    for (const e of st.edges) {
      const vis = Math.min(e.a.rise, e.b.rise);
      if (vis <= 0.01) continue;
      const dx = e.b.x - e.a.x, dz = e.b.z - e.a.z;
      const len = Math.hypot(dx, dz);
      const ang = Math.atan2(-dz, dx);
      const es = st.edgeState[e.key] || st.edgeState[`${e.b.id}|${e.a.id}`];
      const col = es === 'ok' ? C.ok : es === 'bad' ? C.bad : C.link;
      draw('box', model((e.a.x + e.b.x) / 2, 0.0, (e.a.z + e.b.z) / 2, ang, (len / 2) * fix, 0.05 * ease(vis), 0.035 * fix), () => {
        gl.uniform3fv(lit.u.uColor, col); gl.uniform1f(lit.u.uGlow, es ? 0.35 : 0);
      });
    }
    // devices
    for (const n of st.nodes) {
      if (n.rise <= 0.01) continue;
      const s = n.shape;
      const h = s.h * ease(n.rise);
      const geo = s.geo;
      const f = geo === 'box' ? fix : 1;
      const base = n.isClient ? C.client : C.device;
      let col = st.nodeBad[n.id] ? mix3(base, C.bad, 0.65) : base;
      if (st.selected === n.id) col = mix3(col, C.ok, 0.35);
      const glow = (st.hover === n.id ? 0.12 : 0) + (st.selected === n.id ? 0.1 : 0);
      draw(geo, model(n.x, 0, n.z, 0, (s.w / 2) * f, h, (s.d / 2) * f), () => { gl.uniform3fv(lit.u.uColor, col); gl.uniform1f(lit.u.uGlow, glow); });
      if (n.role === 'server' && h > 0.3) {
        // two status slots on the rack face, lit by the device colour
        for (let i = 0; i < 2; i++) {
          draw('box', model(n.x, h * (0.35 + i * 0.3), n.z + (s.d / 2) + 0.005, 0, 0.2 * fix, 0.035, 0.01 * fix), () => {
            gl.uniform3fv(lit.u.uColor, st.nodeBad[n.id] ? C.bad : C.ok); gl.uniform1f(lit.u.uGlow, 0.6);
          });
        }
      }
    }
    // packets
    for (const p of st.packets) {
      const t = ease(p.t);
      const x = lerp(p.a.x, p.b.x, t), z = lerp(p.a.z, p.b.z, t);
      const y = 0.45 + Math.sin(Math.PI * t) * 0.35;
      draw('oct', model(x, y, z, now / 300, 0.11, 0.16, 0.11), () => { gl.uniform3fv(lit.u.uColor, p.ok ? C.ok : C.bad); gl.uniform1f(lit.u.uGlow, 0.9); });
    }

    // translucent decals
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    use(flat);
    gl.uniformMatrix4fv(flat.u.uVP, false, st.vp);
    for (const n of st.nodes) {
      if (n.rise <= 0.01) continue;
      const r = Math.max(n.shape.w, n.shape.d) * 1.5;
      draw('quad', model(n.x, 0.004, n.z, 0, r, 1, r), () => { gl.uniform1i(flat.u.uMode, 1); gl.uniform1f(flat.u.uAlpha, 0.55 * ease(n.rise)); });
      if (st.selected === n.id) {
        draw('quad', model(n.x, 0.006, n.z, 0, r * 0.95, 1, r * 0.95), () => {
          gl.uniform1i(flat.u.uMode, 2); gl.uniform3fv(flat.u.uColor, C.ok); gl.uniform1f(flat.u.uAlpha, 0.9); gl.uniform1f(flat.u.uWidth, 0.05);
        });
      }
    }
    for (const p of st.pulses) {
      const t = (now - p.start) / p.dur;
      const r = 0.8 + ease(t) * 2.2;
      draw('quad', model(p.x, 0.008, p.z, 0, r, 1, r), () => {
        gl.uniform1i(flat.u.uMode, 2); gl.uniform3fv(flat.u.uColor, p.color); gl.uniform1f(flat.u.uAlpha, (1 - t) * 0.9); gl.uniform1f(flat.u.uWidth, 0.06);
      });
    }
    if (st.coach > 0.01) {
      // the coach's reach: a ring around the whole network, only in practice
      const r = st.extent * 1.7 * (0.8 + 0.2 * st.coach);
      draw('quad', model(0, 0.01, 0, 0, r, 1, r * 0.85), () => {
        gl.uniform1i(flat.u.uMode, 2); gl.uniform3fv(flat.u.uColor, C.coach); gl.uniform1f(flat.u.uAlpha, 0.75 * st.coach); gl.uniform1f(flat.u.uWidth, 0.012);
      });
    }
    gl.depthMask(true);
    placeLabels();
  }

  function placeLabels() {
    for (const n of st.nodes) {
      if (!n.el) continue;
      const q = project(st.vp, [n.x, n.shape.h * ease(n.rise) + 0.25, n.z], st.w, st.h);
      n.el.style.transform = `translate(${Math.round(q.x)}px, ${Math.round(q.y)}px) translate(-50%, -100%)`;
      n.el.style.opacity = q.behind ? '0' : String(Math.max(0, Math.min(1, n.rise * 1.4 - 0.3)));
      n.el.classList.toggle('selected', st.selected === n.id);
      n.el.classList.toggle('bad', !!st.nodeBad[n.id]);
    }
    for (const p of st.plates) {
      const q = project(st.vp, [p.x, 0, p.d / 2 + 0.15], st.w, st.h);
      p.el.style.transform = `translate(${Math.round(q.x)}px, ${Math.round(q.y)}px) translate(-50%, 0)`;
    }
  }

  // --- picking ---
  function pick(ev) {
    const r = canvas.getBoundingClientRect();
    const mx = ev.clientX - r.left, my = ev.clientY - r.top;
    let best = null, bestD = 52;
    for (const n of st.nodes) {
      if (n.rise < 0.5) continue;
      const q = project(st.vp, [n.x, n.shape.h * 0.5, n.z], st.w, st.h);
      const d = Math.hypot(q.x - mx, q.y - my);
      if (d < bestD) { bestD = d; best = n; }
    }
    return best;
  }
  let drag = null;
  canvas.addEventListener('pointerdown', (e) => { drag = { x: e.clientX, yaw: st.yawTarget, moved: false, id: e.pointerId }; });
  canvas.addEventListener('pointermove', (e) => {
    if (drag && e.pointerId === drag.id) {
      const dx = e.clientX - drag.x;
      if (Math.abs(dx) > 4) {
        drag.moved = true;
        if (!canvas.hasPointerCapture(e.pointerId)) canvas.setPointerCapture(e.pointerId);
      }
      if (drag.moved) { st.yawTarget = drag.yaw - dx * 0.008; invalidate(); }
      return;
    }
    const n = st.vp ? pick(e) : null;
    const id = n ? n.id : null;
    if (id !== st.hover) { st.hover = id; canvas.classList.toggle('pointing', !!id); invalidate(); }
  });
  canvas.addEventListener('pointerup', (e) => {
    const wasDrag = drag && drag.moved;
    drag = null;
    if (wasDrag || !st.vp) return;
    const n = pick(e);
    if (n) onSelect(n.id);
  });
  canvas.addEventListener('pointerleave', () => { if (st.hover) { st.hover = null; canvas.classList.remove('pointing'); invalidate(); } });
  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); if (st.disposed) return; st.lost = true; onLost(); });
  const onVis = () => { if (!document.hidden) invalidate(); };
  document.addEventListener('visibilitychange', onVis);
  resize();

  function anim(dur, step, done) {
    if (reducedMotion()) { step(1); if (done) done(); invalidate(); return; }
    st.anims.push({ start: performance.now(), dur, step, done });
    invalidate();
  }

  return {
    canvas,
    // Show a scenario. With rise, devices grow out of the floor.
    setScenario(sc, { coach = false, rise = false } = {}) {
      const w = buildWorld(sc, rise ? 0 : 1);
      setWorld(w);
      st.sc = sc;
      st.edgeState = {}; st.nodeBad = {}; st.packets = []; st.pulses = [];
      st.coachTarget = coach ? 1 : 0;
      if (!rise) st.coach = st.coachTarget;
      if (rise) {
        staggerRise(st.nodes);
      }
      invalidate();
    },
    select(id) { st.selected = id; invalidate(); },
    setCoach(on) { st.coachTarget = on ? 1 : 0; invalidate(); },
    // Replay the real path a check took: one hop after another.
    trace(hops) {
      st.edgeState = {}; st.nodeBad = {}; st.packets = []; st.pulses = [];
      const seq = hops.filter((h) => st.byId[h.from]);
      if (reducedMotion()) {
        for (const h of seq) markHop(h);
        invalidate();
        return;
      }
      let i = 0;
      const next = () => {
        if (i >= seq.length || st.disposed) return;
        const h = seq[i++];
        const a = st.byId[h.from], b = st.byId[h.to];
        if (!b) { markHop(h); next(); return; }
        const p = { a, b, ok: h.ok, t: 0 };
        st.packets.push(p);
        anim(380, (t) => { p.t = t; }, () => {
          st.packets = st.packets.filter((x) => x !== p);
          markHop(h);
          next();
        });
      };
      next();
    },
    rotate(dir) { st.yawTarget += dir * (Math.PI / 4); invalidate(); },
    resetView() { st.yawTarget = -0.35; invalidate(); },
    // The Independence Switch: the coach ring closes, the practice network
    // sinks, and the transfer network (real devices and addresses) rises.
    switchTo(next, done) {
      if (reducedMotion()) {
        this.setScenario(next, { coach: false });
        if (done) done();
        return;
      }
      st.coachTarget = 0;
      const old = st.nodes;
      setTimeout(() => {
        anim(650, (t) => { for (const n of old) n.rise = 1 - t; }, () => {
          const w = buildWorld(next, 0);
          setWorld(w);
          st.sc = next;
          st.edgeState = {}; st.nodeBad = {};
          staggerRise(st.nodes, () => {
            for (const n of st.nodes) if (n.isClient) st.pulses.push({ x: n.x, z: n.z, start: performance.now(), dur: 1400, color: C.ok });
            invalidate();
            if (done) done();
          });
        });
      }, 500);
      invalidate();
    },
    dispose() {
      st.disposed = true;
      if (st.raf) cancelAnimationFrame(st.raf);
      if (ro) ro.disconnect(); else window.removeEventListener('resize', resize);
      document.removeEventListener('visibilitychange', onVis);
      for (const b of Object.values(buffers)) gl.deleteBuffer(b.b);
      gl.deleteProgram(lit.p); gl.deleteProgram(flat.p);
      const lose = gl.getExtension('WEBGL_lose_context');
      if (lose) lose.loseContext();
      canvas.remove();
      labels.remove();
    },
  };

  function staggerRise(nodes, done) {
    let left = nodes.length;
    if (!left) { if (done) done(); return; }
    nodes.forEach((n) => {
      n.rise = 0;
      setTimeout(() => anim(620, (t) => { n.rise = t; }, () => { left--; if (!left && done) done(); }), reducedMotion() ? 0 : n.col * 170 + 60);
    });
  }
  function markHop(h) {
    const key = `${h.from}|${h.to}`;
    const a = st.byId[h.from], b = st.byId[h.to];
    if (a && b) st.edgeState[key] = h.ok ? 'ok' : 'bad';
    if (!h.ok) {
      const at = b || a;
      st.nodeBad[at.id] = true;
      st.pulses.push({ x: at.x, z: at.z, start: performance.now(), dur: 1100, color: C.bad });
    }
    invalidate();
  }
}
