// A small WebGL2 renderer written for OFFSCRIPT. No third-party code.
//
// One frame is: shadow map of the key lamp -> mirrored pass for the polished
// floor -> main HDR pass (multisampled) -> bloom -> tone map, vignette, dither.
// It draws a fixed vocabulary (devices, floor tape, light lines, decals, beams)
// rather than a general scene graph, which keeps it fast on laptop graphics.

// ---------- maths ----------
export const V = {
  add: (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]],
  sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
  mul: (a, s) => [a[0] * s, a[1] * s, a[2] * s],
  dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  norm: (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; },
  mix: (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t],
};

export const M = {
  mul(a, b) {
    const o = new Float32Array(16);
    for (let c = 0; c < 4; c += 1) for (let r = 0; r < 4; r += 1) o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
    return o;
  },
  // ox, oy shift the picture in clip space (a lens shift), so the subject can
  // sit clear of text without distorting the perspective.
  perspective(fov, aspect, near, far, ox = 0, oy = 0) {
    const f = 1 / Math.tan(fov / 2);
    return new Float32Array([f / aspect, 0, 0, 0, 0, f, 0, 0, -ox, -oy, (far + near) / (near - far), -1, 0, 0, (2 * far * near) / (near - far), 0]);
  },
  lookAt(eye, at, up = [0, 1, 0]) {
    const z = V.norm(V.sub(eye, at));
    const x = V.norm(V.cross(up, z));
    const y = V.cross(z, x);
    return new Float32Array([x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -V.dot(x, eye), -V.dot(y, eye), -V.dot(z, eye), 1]);
  },
  place(p, s = 1, ry = 0) {
    const c = Math.cos(ry) * s;
    const n = Math.sin(ry) * s;
    return new Float32Array([c, 0, -n, 0, 0, s, 0, 0, n, 0, c, 0, p[0], p[1], p[2], 1]);
  },
  // Maps +y onto `dir`, for beams.
  aim(p, dir, radius, length) {
    const y = V.norm(dir);
    const x = V.norm(V.cross(Math.abs(y[1]) > 0.99 ? [0, 0, 1] : [0, 1, 0], y));
    const z = V.cross(x, y);
    return new Float32Array([x[0] * radius, x[1] * radius, x[2] * radius, 0, y[0] * length, y[1] * length, y[2] * length, 0, z[0] * radius, z[1] * radius, z[2] * radius, 0, p[0], p[1], p[2], 1]);
  },
};

// ---------- geometry ----------
// Vertex = position(3) normal(3) material(4: albedo, roughness, metalness, light channel)
export class MeshBuilder {
  constructor() { this.v = []; this.i = []; }

  box([cx, cy, cz], [w, h, d], r, mat, tilt = 0) {
    const half = [w / 2, h / 2, d / 2];
    r = Math.min(r, ...half);
    const seg = 3;
    const ring = (hh) => {
      const a = [];
      for (let i = 0; i <= seg; i += 1) a.push(-hh + r * (i / seg));
      for (let i = 0; i <= seg; i += 1) a.push(hh - r + r * (i / seg));
      return a;
    };
    const cs = Math.cos(tilt);
    const sn = Math.sin(tilt);
    for (let axis = 0; axis < 3; axis += 1) {
      const ua = (axis + 1) % 3;
      const va = (axis + 2) % 3;
      const us = ring(half[ua]);
      const vs = ring(half[va]);
      for (const side of [-1, 1]) {
        const base = this.v.length / 10;
        for (const vv of vs) {
          for (const uu of us) {
            const p = [0, 0, 0];
            p[axis] = side * half[axis];
            p[ua] = uu;
            p[va] = vv;
            const inner = p.map((x, k) => Math.max(-(half[k] - r), Math.min(half[k] - r, x)));
            const n = V.norm(V.sub(p, inner));
            const q = V.add(inner, V.mul(n, r));
            // tilt about the local x axis, then move into place
            this.v.push(q[0] + cx, q[1] * cs - q[2] * sn + cy, q[1] * sn + q[2] * cs + cz, n[0], n[1] * cs - n[2] * sn, n[1] * sn + n[2] * cs, ...mat);
          }
        }
        const W = us.length;
        for (let y = 0; y < vs.length - 1; y += 1) {
          for (let x = 0; x < W - 1; x += 1) {
            const a = base + y * W + x;
            const quad = [a, a + 1, a + W + 1, a, a + W + 1, a + W];
            this.i.push(...(side > 0 ? quad : quad.reverse()));
          }
        }
      }
    }
    return this;
  }

  // Bevelled disc or cylinder standing on y, or lying along x when `lie` is set.
  disc([cx, cy, cz], radius, h, bevel, mat, lie = false, segs = 44) {
    const pts = [[0, -h / 2, 0, -1]];
    const B = 4;
    for (let i = 0; i <= B; i += 1) { const a = (i / B) * Math.PI / 2; pts.push([radius - bevel + Math.sin(a) * bevel, -h / 2 + bevel - Math.cos(a) * bevel, Math.sin(a), -Math.cos(a)]); }
    for (let i = 0; i <= B; i += 1) { const a = (i / B) * Math.PI / 2; pts.push([radius - bevel + Math.cos(a) * bevel, h / 2 - bevel + Math.sin(a) * bevel, Math.cos(a), Math.sin(a)]); }
    pts.push([0, h / 2, 0, 1]);
    const base = this.v.length / 10;
    for (let s = 0; s <= segs; s += 1) {
      const a = (s / segs) * Math.PI * 2;
      const c = Math.cos(a);
      const n = Math.sin(a);
      for (const [r, y, nr, ny] of pts) {
        const p = [c * r, y, n * r];
        const q = [c * nr, ny, n * nr];
        if (lie) this.v.push(p[1] + cx, p[0] + cy, p[2] + cz, q[1], q[0], q[2], ...mat);
        else this.v.push(p[0] + cx, p[1] + cy, p[2] + cz, ...q, ...mat);
      }
    }
    const R = pts.length;
    for (let s = 0; s < segs; s += 1) {
      for (let k = 0; k < R - 1; k += 1) {
        const a = base + s * R + k;
        const quad = [a, a + 1, a + R + 1, a, a + R + 1, a + R];
        this.i.push(...(lie ? quad.reverse() : quad));
      }
    }
    return this;
  }
}

// ---------- shaders ----------
const HEAD = '#version 300 es\nprecision highp float;\nprecision highp int;\n';

const LIGHTING = `
#define NL 14
uniform vec3 uCam;
uniform vec4 uLP[NL];   // xyz, tangent of the cone half-angle (0 = plain point light)
uniform vec4 uLD[NL];   // cone axis
uniform vec4 uLC[NL];   // rgb * intensity, reach
uniform int uLN;
uniform vec3 uKeyPos, uKeyDir, uKeyCol;
uniform vec2 uKeyCone;  // cos(outer), cos(inner)
uniform mat4 uKeyVP;
uniform highp sampler2DShadow uShadow;
uniform vec3 uEnvA, uEnvB; // overhead soft box, back strip
const float PI = 3.14159265;

float slab(vec2 q, vec2 h, float s){
  vec2 a = smoothstep(h + s, h - s, abs(q));
  return a.x * a.y;
}
vec3 envSpec(vec3 d, float r){
  float s = .03 + r * .7;
  vec3 c = vec3(0.);
  if (d.y > .02) c += uEnvA * slab(d.xz / d.y - vec2(-.15, -.35), vec2(1.9, .34), s);
  if (d.z < -.02) c += uEnvB * slab(d.xy / -d.z - vec2(0., .42), vec2(3.2, .11), s * .6);
  return c + uEnvA * .035;
}
vec3 brdf(vec3 N, vec3 Vw, vec3 L, vec3 alb, float rough, float metal){
  vec3 H = normalize(Vw + L);
  float nl = max(dot(N, L), 0.), nv = max(dot(N, Vw), 1e-3), nh = max(dot(N, H), 0.), vh = max(dot(Vw, H), 0.);
  float a = rough * rough, a2 = a * a, d = nh * nh * (a2 - 1.) + 1.;
  float D = a2 / (PI * d * d);
  float k = (rough + 1.) * (rough + 1.) / 8.;
  float G = 1. / ((nl * (1. - k) + k) * (nv * (1. - k) + k));
  vec3 F0 = mix(vec3(.04), alb, metal);
  vec3 F = F0 + (1. - F0) * pow(1. - vh, 5.);
  return ((1. - F) * (1. - metal) * alb / PI + D * G * .25 * F) * nl;
}
float keyShadow(vec3 P, vec3 N){
  vec4 q = uKeyVP * vec4(P + N * .02, 1.);
  vec3 s = q.xyz / q.w * .5 + .5;
  if (s.x < 0. || s.x > 1. || s.y < 0. || s.y > 1.) return 1.;
  float t = 0.;
  float px = 1.6 / 1024.;
  for (int y = -2; y <= 2; y++) for (int x = -2; x <= 2; x++) t += texture(uShadow, vec3(s.xy + vec2(x, y) * px, s.z - .0012));
  return t / 25.;
}
vec3 lit(vec3 P, vec3 N, vec3 Vw, vec3 alb, float rough, float metal){
  vec3 c = vec3(0.);
  vec3 K = uKeyPos - P;
  float kd = length(K); K /= kd;
  float cone = smoothstep(uKeyCone.x, uKeyCone.y, dot(-K, uKeyDir));
  if (cone > 0.) c += uKeyCol * cone * 90. / (kd * kd) * keyShadow(P, N) * brdf(N, Vw, K, alb, rough, metal);
  for (int i = 0; i < NL; i++) {
    if (i >= uLN) break;
    vec3 L = uLP[i].xyz - P;
    float d = length(L); L /= d;
    float reach = uLC[i].w;
    float w = clamp(1. - pow(d / reach, 4.), 0., 1.);
    float at = w * w / (d * d + .05);
    if (uLP[i].w > 0.) {
      vec3 q = P - uLP[i].xyz;
      float ax = dot(q, uLD[i].xyz);
      float rad = uLP[i].w * ax;
      at *= ax > 0. ? smoothstep(rad * 1.1, rad * .66, length(q - uLD[i].xyz * ax)) : 0.;
    }
    c += uLC[i].rgb * at * brdf(N, Vw, L, alb, rough, metal);
  }
  return c;
}
float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1,0)), f.x), mix(hash(i + vec2(0,1)), hash(i + vec2(1,1)), f.x), f.y); }
`;

const OBJ_VS = `${HEAD}
layout(location=0) in vec3 aPos; layout(location=1) in vec3 aNor; layout(location=2) in vec4 aMat;
uniform mat4 uVP, uModel;
out vec3 vP, vN, vL; out vec4 vM;
void main(){ vec4 w = uModel * vec4(aPos, 1.); vP = w.xyz; vN = mat3(uModel) * aNor; vM = aMat; vL = aPos; gl_Position = uVP * w; }`;

const OBJ_FS = `${HEAD}${LIGHTING}
in vec3 vP, vN, vL; in vec4 vM;
// uPage, laptop only: 0 plain, 1 blank page, 2 page failed, 3 page open
uniform vec3 uE[4]; uniform float uPage; uniform vec2 uScan; // height of the reading band, strength
uniform vec3 uScanCol; uniform float uLift;
out vec4 o;
float bar(vec2 q, vec4 r){ vec2 a = step(r.xy, q) * step(q, r.zw); return a.x * a.y; }
// What the laptop's browser shows: an address bar, then a page, or an error.
float page(vec2 q){
  float c = .30;
  c = mix(c, .13, bar(q, vec4(0., .86, 1., 1.)));
  c = mix(c, .62, bar(q, vec4(.12, .895, .80, .965)));
  if (uPage > 2.5) {
    c = mix(c, .85, bar(q, vec4(.08, .60, .92, .78)));
    for (int i = 0; i < 3; i++) c = mix(c, .60, bar(q, vec4(.08 + float(i) * .29, .14, .34 + float(i) * .29, .50)));
  } else if (uPage > 1.5) {
    c = mix(c, .95, bar(q, vec4(.36, .44, .64, .52)));
    c = mix(c, .52, bar(q, vec4(.28, .30, .72, .34)));
  } else {
    c = mix(c, .40, bar(q, vec4(.28, .42, .72, .46)));
  }
  return c;
}
void main(){
  if (vP.y < -.001) discard;
  vec3 N = normalize(vN), Vw = normalize(uCam - vP);
  float rough = vM.y, metal = vM.z;
  vec3 alb = vec3(vM.x) * mix(.94, 1.04, noise(vP.xz * 90. + vP.y * 60.));
  float ao = mix(.3, 1., smoothstep(0., .42, vP.y));
  vec3 c = lit(vP, N, Vw, alb, rough, metal);
  vec3 R = reflect(-Vw, N);
  vec3 F0 = mix(vec3(.04), alb, metal);
  vec3 F = F0 + (max(vec3(1. - rough), F0) - F0) * pow(1. - max(dot(N, Vw), 0.), 5.);
  c += envSpec(R, rough) * F * ao;
  c += (uEnvA * (.5 + .5 * N.y) * .16 + uEnvB * .05 * max(-N.z, 0.)) * alb * (1. - metal * .7) * ao;
  c *= 1. + uLift;
  int ch = int(vM.w + .5);
  vec3 em = uE[ch];
  if (ch == 2 && uPage > .5) em *= page(vec2(vL.x / 1.19 + .5, (vL.y - .128) / .694)) * 1.7;
  c += em;
  float band = exp(-pow((vP.y - uScan.x) * 11., 2.));
  c += uScanCol * band * uScan.y * (.35 + .65 * pow(1. - abs(dot(N, Vw)), 1.5));
  o = vec4(min(c, vec3(14.)), 1.);
}`;

const DEPTH_FS = `${HEAD}in vec3 vP; out vec4 o; void main(){ if (vP.y < 0.) discard; o = vec4(1.); }`;

const FLOOR_VS = `${HEAD}
layout(location=0) in vec2 aPos; uniform mat4 uVP; uniform vec2 uSpan; out vec3 vP;
void main(){ vP = vec3(aPos.x * uSpan.x, 0., aPos.y * uSpan.y - 4.); gl_Position = uVP * vec4(vP, 1.); }`;

const FLOOR_FS = `${HEAD}${LIGHTING}
in vec3 vP; out vec4 o;
uniform sampler2D uRefl; uniform vec2 uRes; uniform float uMirror;
uniform vec4 uFoot[10]; uniform int uFootN; // x, z, radius, weight
uniform vec4 uArea[2]; uniform int uAreaN;  // x0, z0, x1, z1
uniform vec3 uBg;
float tape(vec2 p, vec4 a, float w){
  vec2 c = (a.xy + a.zw) * .5, h = (a.zw - a.xy) * .5;
  vec2 q = abs(p - c) - h;
  float d = abs(max(q.x, q.y));
  float fw = fwidth(d) + 1e-4;
  // tape runs past the corner a little, the way it does on a rehearsal floor
  float over = step(max(q.x, q.y), .16) * step(min(q.x, q.y), .16);
  float lx = smoothstep(w + fw, w - fw, abs(q.x)) * step(q.y, .16);
  float lz = smoothstep(w + fw, w - fw, abs(q.y)) * step(q.x, .16);
  return max(lx, lz) * over;
}
void main(){
  vec2 p = vP.xz;
  vec3 Vw = normalize(uCam - vP);
  float fog = smoothstep(9., 21., length(p - vec2(0., 0.)));
  // painted boards: thin seams, brush grain, worn patches
  float bx = p.y / .92;
  float seam = abs(fract(bx) - .5) * 2.;
  float fw = fwidth(bx) * 2.;
  float groove = smoothstep(1. - .02 - fw, 1. - .004, seam) * clamp(.06 / fw, 0., 1.);
  float id = hash(vec2(floor(bx), 3.));
  float near = clamp(1.4 - fwidth(p.y) * 34., 0., 1.); // fade detail the pixel grid cannot hold
  float grain = mix(.5, noise(vec2(p.x * 1.6 + id * 40., p.y * 46.)), near);
  float worn = noise(p * .8) * .6 + noise(p * 2.7) * .4;
  float rough = mix(.36, .47, worn) + grain * .06;
  vec3 alb = vec3(.030 + .010 * id + .012 * grain) * (1. - groove * .8);
  vec3 N = normalize(vec3((grain - .5) * .022, 1., (noise(p * vec2(9., 60.)) - .5) * .03 * near));
  float tp = 0.;
  for (int i = 0; i < uAreaN; i++) tp = max(tp, tape(p, uArea[i], .034));
  tp *= .72 + .28 * noise(p * 34.);
  alb = mix(alb, vec3(.27), tp);
  rough = mix(rough, .75, tp);
  vec3 c = lit(vP, N, Vw, alb, rough, 0.);
  float ao = 1.;
  for (int i = 0; i < uFootN; i++) {
    float d = length(p - uFoot[i].xy) / uFoot[i].z;
    ao *= 1. - uFoot[i].w * exp(-d * d * 2.2);
  }
  float nv = max(dot(N, Vw), 0.);
  float fres = .05 + .95 * pow(1. - nv, 5.);
  if (uMirror > 0.) {
    vec2 uv = gl_FragCoord.xy / uRes + N.xz * vec2(.35, .12);
    float lod = 1.2 + rough * 5.;
    vec3 r = textureLod(uRefl, uv, lod).rgb * .6 + textureLod(uRefl, uv, lod + 1.4).rgb * .4;
    c += r * (fres * 1.6 + .30) * (1. - tp * .8) * (1. - groove * .7);
  }
  c += envSpec(reflect(-Vw, N), rough) * fres * .5 * (1. - fog);
  c += uEnvA * alb * .12;
  c += vec3(.011, .012, .013) * tp;
  c *= ao;
  o = vec4(mix(min(c, vec3(14.)), uBg, fog), 1.);
}`;

// A line on the floor: tape dashes until proven, then light that fills along it.
const LINE_VS = `${HEAD}
layout(location=0) in vec2 aPos; uniform mat4 uVP; uniform vec3 uP0, uP1, uP2; uniform float uW;
out float vT, vS;
void main(){
  float t = aPos.x, u = 1. - t;
  vec3 p = uP0 * u * u + uP1 * 2. * u * t + uP2 * t * t;
  vec3 d = normalize((uP1 - uP0) * u + (uP2 - uP1) * t);
  p += vec3(-d.z, 0., d.x) * aPos.y * uW * 6.;
  vT = t; vS = aPos.y * 6.;
  gl_Position = uVP * vec4(p.x, .006, p.z, 1.);
}`;
const LINE_FS = `${HEAD}
in float vT, vS; out vec4 o;
uniform float uLen, uProg, uDir, uBase, uGlow, uHead; uniform vec3 uCol;
void main(){
  float d = abs(vS), fw = fwidth(vS) + 1e-4;
  float core = smoothstep(1. + fw, 1. - fw, d);
  float dashT = vT * uLen / .34;
  float dash = smoothstep(.0, .06, .31 - abs(fract(dashT) - .5));
  float ends = smoothstep(0., .02, vT) * smoothstep(1., .98, vT);
  float t = uDir > 0. ? vT : 1. - vT;
  float on = smoothstep(uProg + .004, uProg - .004, t) * step(.001, uProg);
  vec3 tape = vec3(uBase) * core * dash * (1. - on);
  float tip = uHead * exp(-pow((t - uProg) * uLen * 2.2, 2.));
  vec3 light = uCol * on * (core * 1.15 + exp(-d * d * .2) * .075 * uGlow) + uCol * tip * exp(-d * d * .5) * 2.;
  o = vec4((tape + light) * ends, max(core * dash * .9 * (1. - on) * step(.001, uBase), core * on) * ends);
}`;

const DECAL_VS = `${HEAD}
layout(location=0) in vec2 aPos; uniform mat4 uVP; uniform vec3 uC; uniform float uS; out vec2 vQ;
void main(){ vQ = aPos; gl_Position = uVP * vec4(uC.x + aPos.x * uS, .009, uC.z + aPos.y * uS, 1.); }`;
const DECAL_FS = `${HEAD}
in vec2 vQ; out vec4 o; uniform int uKind; uniform vec3 uCol; uniform float uA, uK;
void main(){
  float a = 0.; vec2 q = abs(vQ); float fw = fwidth(vQ.x) + 1e-4;
  if (uKind == 0) {            // spike marks: four taped corners around the selected device
    float r = .80, w = .055, L = .30;
    float x = smoothstep(w + fw, w - fw, abs(q.x - r)) * step(r - L, q.y) * step(q.y, r + w);
    float y = smoothstep(w + fw, w - fw, abs(q.y - r)) * step(r - L, q.x) * step(q.x, r + w);
    a = max(x, y);
  } else if (uKind == 1) {     // a ring spreading from an arrival
    float d = length(vQ);
    a = exp(-pow((d - uK) * 22., 2.)) * (1. - uK);
  } else {                     // a taped cross: nothing answered at this address
    vec2 r = vec2(vQ.x + vQ.y, vQ.x - vQ.y) * .7071;
    float w = .085;
    float c1 = smoothstep(w + fw, w - fw, abs(r.x)) * step(abs(r.y), .72);
    float c2 = smoothstep(w + fw, w - fw, abs(r.y)) * step(abs(r.x), .72);
    a = max(c1, c2);
  }
  o = vec4(uCol * a * uA, a * uA * (uKind == 1 ? 0. : 1.));
}`;

const BEAM_VS = `${HEAD}
layout(location=0) in vec3 aPos; layout(location=1) in vec3 aNor; uniform mat4 uVP, uModel; out vec3 vP, vN; out float vH;
void main(){ vec4 w = uModel * vec4(aPos, 1.); vP = w.xyz; vN = mat3(uModel) * aNor; vH = aPos.y; gl_Position = uVP * w; }`;
const BEAM_FS = `${HEAD}
in vec3 vP, vN; in float vH; out vec4 o; uniform vec3 uCam, uCol; uniform float uA, uTime;
float hash(vec3 p){ p = fract(p * .3183 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float n3(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f);
  return mix(mix(mix(hash(i), hash(i+vec3(1,0,0)), f.x), mix(hash(i+vec3(0,1,0)), hash(i+vec3(1,1,0)), f.x), f.y),
             mix(mix(hash(i+vec3(0,0,1)), hash(i+vec3(1,0,1)), f.x), mix(hash(i+vec3(0,1,1)), hash(i+vec3(1,1,1)), f.x), f.y), f.z); }
void main(){
  float f = abs(dot(normalize(vN), normalize(uCam - vP)));
  float a = pow(f, 3.2) * smoothstep(0., .62, vH) * mix(1., .2, smoothstep(.55, 1., vH));
  a *= .7 + .6 * n3(vP * 1.5 + vec3(uTime * .12, -uTime * .05, 0.));
  o = vec4(uCol * a * uA, 0.);
}`;

const QUAD_VS = `${HEAD}layout(location=0) in vec2 aPos; out vec2 vU; void main(){ vU = aPos * .5 + .5; gl_Position = vec4(aPos, 0., 1.); }`;
const DOWN_FS = `${HEAD}in vec2 vU; out vec4 o; uniform sampler2D uT; uniform vec2 uPx; uniform float uFirst;
void main(){ vec3 c = texture(uT, vU).rgb * 4.;
  c += texture(uT, vU + uPx).rgb + texture(uT, vU - uPx).rgb + texture(uT, vU + vec2(uPx.x, -uPx.y)).rgb + texture(uT, vU - vec2(uPx.x, -uPx.y)).rgb;
  c /= 8.; if (uFirst > 0.) { float l = max(c.r, max(c.g, c.b)); c *= smoothstep(.55, 1.6, l); } o = vec4(c, 1.); }`;
const UP_FS = `${HEAD}in vec2 vU; out vec4 o; uniform sampler2D uT; uniform vec2 uPx;
void main(){ vec3 c = vec3(0.);
  c += texture(uT, vU + vec2(-2., 0.) * uPx).rgb + texture(uT, vU + vec2(2., 0.) * uPx).rgb + texture(uT, vU + vec2(0., 2.) * uPx).rgb + texture(uT, vU + vec2(0., -2.) * uPx).rgb;
  c += 2. * (texture(uT, vU + uPx).rgb + texture(uT, vU - uPx).rgb + texture(uT, vU + vec2(uPx.x, -uPx.y)).rgb + texture(uT, vU - vec2(uPx.x, -uPx.y)).rgb);
  o = vec4(c / 12., 1.); }`;
const FINAL_FS = `${HEAD}in vec2 vU; out vec4 o; uniform sampler2D uT, uB; uniform float uSeed, uExp;
vec3 film(vec3 x){ return clamp((x * (2.51 * x + .03)) / (x * (2.43 * x + .59) + .14), 0., 1.); }
float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233)) + uSeed) * 43758.5453); }
void main(){
  vec3 c = texture(uT, vU).rgb + texture(uB, vU).rgb * .30;
  vec2 q = vU - .5; c *= 1. - dot(q, q) * .55;
  c *= uExp;
  float l = dot(c, vec3(.2126, .7152, .0722));
  c = mix(c, vec3(l), smoothstep(2., 12., l) * .3); // very bright light loses its tint, as film does
  c = pow(film(c), vec3(1. / 2.2));
  c += (h(gl_FragCoord.xy) + h(gl_FragCoord.yx + 7.) - 1.) / 255.; // dither: no banding in the dark
  o = vec4(c, 1.);
}`;

// ---------- renderer ----------
export function createRenderer(canvas, { force = false } = {}) {
  const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, depth: false, stencil: false, powerPreference: 'high-performance', failIfMajorPerformanceCaveat: !force });
  if (!gl || !gl.getExtension('EXT_color_buffer_float')) return null;
  gl.getExtension('OES_texture_float_linear');

  const programs = new Map();
  function program(name, vs, fs) {
    const p = gl.createProgram();
    for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
      const s = gl.createShader(type);
      gl.shaderSource(s, src);
      gl.compileShader(s);
      gl.attachShader(p, s);
      gl.deleteShader(s);
    }
    gl.linkProgram(p);
    programs.set(name, { p, name, u: null });
  }
  program('obj', OBJ_VS, OBJ_FS);
  program('depth', OBJ_VS, DEPTH_FS);
  program('floor', FLOOR_VS, FLOOR_FS);
  program('line', LINE_VS, LINE_FS);
  program('decal', DECAL_VS, DECAL_FS);
  program('beam', BEAM_VS, BEAM_FS);
  program('down', QUAD_VS, DOWN_FS);
  program('up', QUAD_VS, UP_FS);
  program('final', QUAD_VS, FINAL_FS);

  let cur = null;
  function use(name) {
    const e = programs.get(name);
    if (!e.u) { // first use: check the link once and cache uniform locations
      if (!gl.getProgramParameter(e.p, gl.LINK_STATUS) && !gl.isContextLost()) {
        const logs = gl.getAttachedShaders(e.p).map((s) => gl.getShaderInfoLog(s)).join('\n');
        throw new Error(`shader ${name}: ${gl.getProgramInfoLog(e.p)} ${logs}`);
      }
      e.u = {};
      const n = gl.getProgramParameter(e.p, gl.ACTIVE_UNIFORMS) || 0;
      for (let i = 0; i < n; i += 1) {
        const info = gl.getActiveUniform(e.p, i);
        const key = info.name.replace(/\[0\]$/, '');
        e.u[key] = gl.getUniformLocation(e.p, info.name);
      }
    }
    gl.useProgram(e.p);
    cur = e.u;
  }
  const u1 = (k, v) => cur[k] && gl.uniform1f(cur[k], v);
  const ui = (k, v) => cur[k] && gl.uniform1i(cur[k], v);
  const u2 = (k, a, b) => cur[k] && gl.uniform2f(cur[k], a, b);
  const u3 = (k, v) => cur[k] && gl.uniform3f(cur[k], v[0], v[1], v[2]);
  const um = (k, m) => cur[k] && gl.uniformMatrix4fv(cur[k], false, m);

  function buffer(data, target = gl.ARRAY_BUFFER) {
    const b = gl.createBuffer();
    gl.bindBuffer(target, b);
    gl.bufferData(target, data, gl.STATIC_DRAW);
    return b;
  }
  function mesh(builder) {
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    buffer(new Float32Array(builder.v));
    for (const [loc, size, off] of [[0, 3, 0], [1, 3, 12], [2, 4, 24]]) { gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 40, off); }
    buffer(new Uint32Array(builder.i), gl.ELEMENT_ARRAY_BUFFER);
    gl.bindVertexArray(null);
    return { vao, n: builder.i.length };
  }
  function flat(points) {
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    buffer(new Float32Array(points));
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.bindVertexArray(null);
    return vao;
  }
  const quad = flat([-1, -1, 1, -1, -1, 1, 1, 1]);
  const SEG = 40;
  const strip = [];
  for (let i = 0; i <= SEG; i += 1) strip.push(i / SEG, -1, i / SEG, 1);
  const line = flat(strip);
  const cone = (() => {
    const v = [];
    const idx = [];
    const S = 40;
    for (let i = 0; i <= S; i += 1) {
      const a = (i / S) * Math.PI * 2;
      const c = Math.cos(a);
      const s = Math.sin(a);
      v.push(c * 0.1, 0, s * 0.1, c, 0, s, 0, 0, 0, 0, c, 1, s, c, 0, s, 0, 0, 0, 0);
      if (i < S) { const b = i * 2; idx.push(b, b + 1, b + 3, b, b + 3, b + 2); }
    }
    return mesh({ v, i: idx });
  })();

  // ---------- targets ----------
  let W = 0;
  let H = 0;
  let T = null;
  let samples = 4;
  const SH = 1024;
  const shadowTex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, shadowTex);
  gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, SH, SH);
  for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE], [gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
  const shadowFbo = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, shadowFbo);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, shadowTex, 0);
  gl.drawBuffers([gl.NONE]);

  function target(w, h, mips = false, depth = false) {
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texStorage2D(gl.TEXTURE_2D, mips ? Math.floor(Math.log2(Math.max(w, h))) + 1 : 1, gl.RGBA16F, w, h);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mips ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    const fbo = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    let rb = null;
    if (depth) {
      rb = gl.createRenderbuffer();
      gl.bindRenderbuffer(gl.RENDERBUFFER, rb);
      gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, w, h);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, rb);
    }
    return { tex, fbo, rb, w, h };
  }
  function drop(t) {
    if (!t) return;
    gl.deleteTexture(t.tex);
    gl.deleteFramebuffer(t.fbo);
    if (t.rb) gl.deleteRenderbuffer(t.rb);
  }
  function freeTargets() {
    if (!T) return;
    drop(T.hdr);
    drop(T.refl);
    T.bloom.forEach(drop);
    gl.deleteFramebuffer(T.ms);
    gl.deleteRenderbuffer(T.msC);
    gl.deleteRenderbuffer(T.msD);
    T = null;
  }
  function resize(w, h) {
    w = Math.max(16, Math.round(w));
    h = Math.max(16, Math.round(h));
    if (w === W && h === H && T) return;
    freeTargets();
    W = w;
    H = h;
    canvas.width = w;
    canvas.height = h;
    const max = Math.min(samples, gl.getParameter(gl.MAX_SAMPLES));
    const ms = gl.createFramebuffer();
    const msC = gl.createRenderbuffer();
    const msD = gl.createRenderbuffer();
    gl.bindRenderbuffer(gl.RENDERBUFFER, msC);
    gl.renderbufferStorageMultisample(gl.RENDERBUFFER, max, gl.RGBA16F, w, h);
    gl.bindRenderbuffer(gl.RENDERBUFFER, msD);
    gl.renderbufferStorageMultisample(gl.RENDERBUFFER, max, gl.DEPTH_COMPONENT24, w, h);
    gl.bindFramebuffer(gl.FRAMEBUFFER, ms);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, msC);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, msD);
    const bloom = [];
    let bw = w;
    let bh = h;
    for (let i = 0; i < 5; i += 1) { bw = Math.max(2, bw >> 1); bh = Math.max(2, bh >> 1); bloom.push(target(bw, bh)); }
    T = { ms, msC, msD, hdr: target(w, h), refl: target(Math.max(2, w >> 1), Math.max(2, h >> 1), true, true), bloom };
  }

  const bind = (unit, tex, name) => { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, tex); ui(name, unit); };

  const LP = new Float32Array(14 * 4);
  const LC = new Float32Array(14 * 4);
  const LD = new Float32Array(14 * 4);
  function setLighting(f, cam) {
    u3('uCam', cam);
    const n = Math.min(14, f.lights.length);
    for (let i = 0; i < n; i += 1) {
      const l = f.lights[i];
      LP.set([l.pos[0], l.pos[1], l.pos[2], l.cone || 0], i * 4);
      if (l.dir) LD.set(l.dir, i * 4);
      LC.set([l.col[0] * l.k, l.col[1] * l.k, l.col[2] * l.k, l.reach || 6], i * 4);
    }
    if (cur.uLP) gl.uniform4fv(cur.uLP, LP);
    if (cur.uLC) gl.uniform4fv(cur.uLC, LC);
    if (cur.uLD) gl.uniform4fv(cur.uLD, LD);
    ui('uLN', n);
    u3('uKeyPos', f.key.pos);
    u3('uKeyDir', f.key.dir);
    u3('uKeyCol', f.key.col);
    u2('uKeyCone', f.key.cos[0], f.key.cos[1]);
    um('uKeyVP', f.key.vp);
    bind(0, shadowTex, 'uShadow');
    u3('uEnvA', f.envA);
    u3('uEnvB', f.envB);
  }
  function objects(f) {
    for (const o of f.objects) {
      if (cur.uE) gl.uniform3fv(cur.uE, o.emit);
      u2('uScan', o.scan[0], o.scan[1]);
      u3('uScanCol', f.scanCol);
      u1('uLift', o.lift);
      u1('uPage', o.page || 0);
      um('uModel', o.model);
      gl.bindVertexArray(o.mesh.vao);
      gl.drawElements(gl.TRIANGLES, o.mesh.n, gl.UNSIGNED_INT, 0);
    }
  }

  const MIRROR = new Float32Array([1, 0, 0, 0, 0, -1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
  let frameNo = 0;

  function draw(f, quality = { reflect: true }) {
    if (!T || gl.isContextLost()) return;
    frameNo += 1;
    gl.disable(gl.BLEND);
    gl.enable(gl.DEPTH_TEST);
    gl.depthMask(true);
    gl.depthFunc(gl.LEQUAL);
    gl.enable(gl.CULL_FACE);

    // 1. shadow map of the key lamp
    gl.bindFramebuffer(gl.FRAMEBUFFER, shadowFbo);
    gl.viewport(0, 0, SH, SH);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    if (f.key.on) {
      use('depth');
      um('uVP', f.key.vp);
      gl.cullFace(gl.FRONT);
      gl.frontFace(gl.CCW);
      objects(f);
      gl.cullFace(gl.BACK);
    }

    // 2. the set, mirrored, for the polished floor
    if (quality.reflect) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, T.refl.fbo);
      gl.viewport(0, 0, T.refl.w, T.refl.h);
      gl.clearColor(0, 0, 0, 1);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      use('obj');
      um('uVP', M.mul(f.vp, MIRROR));
      setLighting(f, f.cam);
      gl.frontFace(gl.CW);
      objects(f);
      gl.frontFace(gl.CCW);
      gl.bindTexture(gl.TEXTURE_2D, T.refl.tex);
      gl.generateMipmap(gl.TEXTURE_2D);
    }

    // 3. main pass
    gl.bindFramebuffer(gl.FRAMEBUFFER, T.ms);
    gl.viewport(0, 0, W, H);
    gl.clearColor(f.bg[0], f.bg[1], f.bg[2], 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.disable(gl.CULL_FACE);
    use('floor');
    um('uVP', f.vp);
    setLighting(f, f.cam);
    u2('uSpan', 34, 26);
    bind(1, T.refl.tex, 'uRefl');
    u2('uRes', W, H);
    u1('uMirror', quality.reflect ? 1 : 0);
    u3('uBg', f.bg);
    const foot = f.foot.slice(0, 10);
    if (foot.length && cur.uFoot) gl.uniform4fv(cur.uFoot, foot.flat());
    ui('uFootN', foot.length);
    if (f.areas.length && cur.uArea) gl.uniform4fv(cur.uArea, f.areas.flat());
    ui('uAreaN', f.areas.length);
    gl.bindVertexArray(quad);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

    // light drawn on the floor
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    use('line');
    um('uVP', f.vp);
    gl.bindVertexArray(line);
    for (const l of f.lines) {
      u3('uP0', l.p[0]); u3('uP1', l.p[1]); u3('uP2', l.p[2]);
      u1('uW', l.w); u1('uLen', l.len); u1('uProg', l.prog); u1('uDir', l.dir); u1('uBase', l.base); u1('uGlow', l.glow); u1('uHead', l.head || 0);
      u3('uCol', l.col);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, strip.length / 2);
    }
    use('decal');
    um('uVP', f.vp);
    gl.bindVertexArray(quad);
    for (const d of f.decals) {
      u3('uC', d.at); u1('uS', d.size); ui('uKind', d.kind); u3('uCol', d.col); u1('uA', d.a); u1('uK', d.k || 0);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }

    // devices
    gl.disable(gl.BLEND);
    gl.depthMask(true);
    gl.enable(gl.CULL_FACE);
    use('obj');
    um('uVP', f.vp);
    setLighting(f, f.cam);
    objects(f);

    // beams in the haze
    if (f.beams.length) {
      gl.disable(gl.CULL_FACE);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE);
      gl.depthMask(false);
      use('beam');
      um('uVP', f.vp);
      u3('uCam', f.cam);
      u1('uTime', f.time);
      gl.bindVertexArray(cone.vao);
      for (const b of f.beams) {
        um('uModel', b.model); u3('uCol', b.col); u1('uA', b.a);
        gl.drawElements(gl.TRIANGLES, cone.n, gl.UNSIGNED_INT, 0);
      }
      gl.depthMask(true);
      gl.disable(gl.BLEND);
    }

    // 4. resolve, bloom, finish
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, T.ms);
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, T.hdr.fbo);
    gl.blitFramebuffer(0, 0, W, H, 0, 0, W, H, gl.COLOR_BUFFER_BIT, gl.NEAREST);
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.CULL_FACE);
    gl.bindVertexArray(quad);
    use('down');
    let src = T.hdr;
    T.bloom.forEach((b, i) => {
      gl.bindFramebuffer(gl.FRAMEBUFFER, b.fbo);
      gl.viewport(0, 0, b.w, b.h);
      bind(0, src.tex, 'uT');
      u2('uPx', 0.5 / b.w, 0.5 / b.h);
      u1('uFirst', i === 0 ? 1 : 0);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      src = b;
    });
    use('up');
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);
    for (let i = T.bloom.length - 2; i >= 0; i -= 1) {
      const b = T.bloom[i];
      const s = T.bloom[i + 1];
      gl.bindFramebuffer(gl.FRAMEBUFFER, b.fbo);
      gl.viewport(0, 0, b.w, b.h);
      bind(0, s.tex, 'uT');
      u2('uPx', 0.5 / s.w, 0.5 / s.h);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }
    gl.disable(gl.BLEND);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, W, H);
    use('final');
    bind(0, T.hdr.tex, 'uT');
    bind(1, T.bloom[0].tex, 'uB');
    u1('uSeed', (frameNo % 64) * 0.37);
    u1('uExp', f.exposure);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.bindVertexArray(null);
  }

  function setSamples(n) {
    if (n === samples) return;
    samples = n;
    const [w, h] = [W, H];
    W = 0;
    if (w) resize(w, h);
  }
  function dispose() {
    freeTargets();
    const lose = gl.getExtension('WEBGL_lose_context');
    if (lose) lose.loseContext();
  }
  return { gl, mesh, resize, draw, setSamples, dispose, size: () => [W, H] };
}
