// The stage: the network as a taped-out rehearsal floor. One rule governs it:
// LIGHT IS EVIDENCE. Cool daylight means the learner's own check proved it.
// Warm tungsten is the coach. Red is where a check stopped. Everything else is
// neutral grey and stays dark. What is lit is decided in model.js, not here.
import { createRenderer, MeshBuilder, M, V } from './gl.js';
import { layout, skillLayout, distances, linkKey, endOf } from './model.js';

const DAY = [0.43, 0.72, 1.0];
const TUNGSTEN = [1.0, 0.53, 0.17];
const EMBER = [1.0, 0.16, 0.02];
const RED = [1.0, 0.1, 0.045];
const CHALK = [0.82, 0.9, 1.0];
const BG = [0.0048, 0.0056, 0.0066];
const ZERO = [0, 0, 0];

// ---------- devices ----------
// material: albedo, roughness, metalness, light channel (0 none, 1 status, 2 screen/top, 3 plate)
const SHELL = [0.44, 0.4, 0.1, 0];
const TRIM = [0.66, 0.26, 0.92, 0];
const DARK = [0.045, 0.46, 0.0, 0];
const STATUS = [0.02, 0.4, 0, 1];
const SCREEN = [0.015, 0.22, 0, 2];
const PLATE = [0.06, 0.5, 0, 3];
const PAPER = [0.72, 0.8, 0, 0];

const BUILD = {
  client(b) {
    b.box([0, 0.045, 0.14], [1.3, 0.07, 0.86], 0.03, SHELL)
      .box([0, 0.082, 0.04], [1.12, 0.012, 0.44], 0.005, DARK)
      .box([0, 0.082, 0.42], [0.36, 0.01, 0.2], 0.004, TRIM)
      .box([0, 0.47, -0.4], [1.3, 0.84, 0.045], 0.022, SHELL, -0.24)
      .box([0, 0.475, -0.373], [1.19, 0.72, 0.012], 0.005, SCREEN, -0.24)
      .box([0, 0.076, -0.28], [1.1, 0.05, 0.05], 0.02, TRIM);
  },
  router(b) {
    b.box([0, 0.2, 0], [1.36, 0.24, 0.86], 0.06, SHELL)
      .box([0, 0.06, 0], [1.2, 0.08, 0.72], 0.02, DARK)
      .box([0, 0.323, 0.02], [1.16, 0.012, 0.62], 0.005, TRIM);
    for (let i = 0; i < 7; i += 1) b.box([-0.45 + i * 0.15, 0.331, 0.02], [0.05, 0.01, 0.46], 0.004, DARK);
    for (let i = 0; i < 5; i += 1) b.box([-0.46 + i * 0.17, 0.2, 0.428], [0.12, 0.1, 0.02], 0.006, DARK);
    b.box([0.47, 0.2, 0.43], [0.2, 0.05, 0.02], 0.008, STATUS);
    for (const x of [-0.56, 0.56]) b.disc([x, 0.62, -0.34], 0.028, 0.78, 0.02, TRIM, false, 18).disc([x, 0.3, -0.36], 0.05, 0.1, 0.02, DARK, false, 18);
  },
  // A directory drum: a resolver turns names into addresses.
  resolver(b) {
    b.disc([0, 0.07, 0], 0.56, 0.12, 0.03, SHELL);
    for (let i = 0; i < 5; i += 1) {
      b.disc([0, 0.2 + i * 0.145, 0], 0.49, 0.095, 0.022, i % 2 ? SHELL : TRIM);
      b.disc([0, 0.272 + i * 0.145, 0], 0.425, 0.06, 0.005, i === 2 ? STATUS : DARK);
    }
    b.disc([0, 0.94, 0], 0.5, 0.11, 0.035, SHELL).disc([0, 1.01, 0], 0.17, 0.05, 0.02, TRIM);
  },
  server(b) {
    b.box([0, 0.86, 0], [0.92, 1.64, 0.96], 0.05, SHELL)
      .box([0, 0.86, 0.465], [0.78, 1.48, 0.03], 0.01, DARK)
      .box([0, 0.02, 0], [0.8, 0.06, 0.84], 0.015, DARK);
    for (let i = 0; i < 8; i += 1) {
      const y = 0.24 + i * 0.178;
      b.box([-0.05, y, 0.482], [0.6, 0.118, 0.03], 0.012, i % 3 === 1 ? TRIM : SHELL);
      b.box([0.318, y, 0.484], [0.06, 0.05, 0.02], 0.008, STATUS);
    }
  },
  device(b) { // printer
    b.box([0, 0.3, 0], [1.16, 0.46, 0.86], 0.06, SHELL)
      .box([0, 0.575, -0.08], [1.0, 0.1, 0.62], 0.03, TRIM)
      .box([0, 0.36, 0.42], [0.8, 0.1, 0.05], 0.01, DARK)
      .box([0, 0.2, 0.6], [0.8, 0.03, 0.4], 0.012, SHELL)
      .box([0.01, 0.224, 0.58], [0.62, 0.012, 0.42], 0.003, PAPER)
      .box([0.44, 0.46, 0.425], [0.12, 0.05, 0.02], 0.006, STATUS);
  },
};
[0.26, 0.62, 1.0].forEach((h, i) => {
  BUILD[`step${i}`] = (b) => {
    b.box([0, h / 2, 0], [3.1, h, 1.95], 0.035, [0.2, 0.5, 0, 0])
      .box([0, h - 0.004, 0], [2.86, 0.02, 1.71], 0.006, SCREEN)
      .box([0, h - 0.09, 0.977], [2.86, 0.035, 0.012], 0.004, STATUS);
  };
});
const HEIGHT = { client: 0.88, router: 1.0, resolver: 1.05, server: 1.68, device: 0.64, step0: 0.26, step1: 0.62, step2: 1.0 };
const FOOT = { client: 0.86, router: 0.9, resolver: 0.66, server: 0.74, device: 0.82, step0: 1.5, step1: 1.5, step2: 1.5 };

// ---------- motion ----------
const EASE = {
  out: (t) => 1 - (1 - t) ** 3,
  inOut: (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2),
  in: (t) => t * t * t,
  linear: (t) => t,
};
const val = (v) => ({ v });

export function createStage(canvas, { force = false, reduced = () => false, onLayout = () => {}, onLost = () => {} } = {}) {
  const r = createRenderer(canvas, { force });
  if (!r) return null;
  const meshes = {};
  const meshFor = (role) => (meshes[role] ??= (() => { const b = new MeshBuilder(); BUILD[role](b); return r.mesh(b); })());

  // ---- state
  let scenario = null;
  let place = null;
  let nodes = new Map();
  let links = new Map();
  let ghosts = [];
  let pulses = [];
  let packets = [];
  let sourceId = null;
  let selected = null;
  let hovered = null;
  const coach = val(0); // 0 off, 1 the tungsten lamp is on
  const spot = { x: val(-0.6), z: val(0), narrow: val(0) };
  const house = val(0); // lifts the whole set after a working fix
  const glow = val(1); // ghost light level
  const own = val(1); // multiplier for the learner's own light
  let torch = { x: 0, z: 0, tx: 0, tz: 0, k: val(0), on: false };
  const look = { x: 0, y: 0, tx: 0, ty: 0, amount: 0 };
  let insets = { left: 0, right: 0, top: 0, bottom: 0 };
  let css = [0, 0];
  let fit = null; // current framing
  let goal = null; // framing to glide to when the text around the stage changes
  let swapping = false;
  let vp = null;
  let cam = null;
  let lastLayout = '';
  let playToken = 0;
  let pending = null; // evidence to settle to if an animation is interrupted
  let disposed = false;

  // ---- tweens
  const live = new Set();
  function to(a, target, ms = 400, { ease = EASE.out, delay = 0 } = {}) {
    if (reduced() || ms <= 0) { a.tw = null; live.delete(a); a.v = target; wake(); return; }
    a.tw = { from: null, to: target, t0: performance.now() + delay, ms, ease };
    live.add(a);
    wake();
  }
  function set(a, v) { a.tw = null; live.delete(a); a.v = v; wake(); }
  function stepTweens(now) {
    for (const a of live) {
      const w = a.tw;
      if (!w) { live.delete(a); continue; }
      if (now < w.t0) continue;
      if (w.from === null) w.from = a.v;
      const t = Math.min(1, (now - w.t0) / w.ms);
      a.v = w.from + (w.to - w.from) * w.ease(t);
      if (t >= 1) { a.tw = null; live.delete(a); }
    }
  }
  const wait = (ms) => new Promise((res) => setTimeout(res, reduced() ? 0 : ms));

  // ---- building a set
  function makeNodes(from = 0) {
    nodes = new Map();
    for (const n of Object.values(place.nodes)) {
      nodes.set(n.id, { ...n, y: val(from), on: val(0), read: val(0), bad: val(0), sel: val(0), hov: val(0), scan: val(-1), flare: val(0), dim: 0 });
    }
    links = new Map();
    for (const l of place.links) links.set(l.key, makeLink(l.key, l.a, l.b));
    ghosts = [];
    packets = [];
    pulses = [];
  }
  function makeLink(key, a, b) {
    const A = place.nodes[a];
    const B = place.nodes[b];
    const p0 = [A.x, 0, A.z];
    const p2 = [B.x, 0, B.z];
    const d = V.norm(V.sub(p2, p0));
    const span = Math.hypot(p2[0] - p0[0], p2[2] - p0[2]);
    const bow = Math.min(0.5, span * 0.07);
    const p1 = [(p0[0] + p2[0]) / 2 - d[2] * bow, 0, (p0[2] + p2[2]) / 2 + d[0] * bow];
    return { key, a, b, p: [p0, p1, p2], len: span, prog: val(0), dir: 1, bad: false, head: val(0), coached: false };
  }
  const along = (p, t) => { const u = 1 - t; return [0, 1, 2].map((k) => p[0][k] * u * u + p[1][k] * 2 * u * t + p[2][k] * t * t); };

  function show(sc, { lit = null, coachOn = false, portrait = false } = {}) {
    playToken += 1;
    pending = null;
    scenario = sc;
    place = layout(sc, { portrait });
    sourceId = sc.clientId;
    makeNodes(0);
    set(house, 0);
    set(own, 1);
    set(glow, 1);
    set(coach, coachOn ? 1 : 0);
    set(spot.narrow, 0);
    centreSpot(0);
    if (lit) apply(lit, 0);
    fit = null;
    swapping = false;
    wake();
  }
  function centreSpot(ms) { to(spot.x, -0.6, ms); to(spot.z, 0, ms); }

  // Bring every device and line to the state that has been proven.
  function apply(st, ms = 500) {
    if (!scenario) return;
    to(house, st.nodes[sourceId].app === 'open' ? 1 : 0, ms);
    for (const [id, n] of nodes) {
      const s = st.nodes[id];
      to(n.on, s.reached || s.proven ? 1 : s.read ? 0.42 : 0, ms);
      to(n.read, s.read ? 1 : 0, ms);
      to(n.bad, s.stopped || s.app === 'closed' ? 1 : 0, ms);
      if (n.scan.v >= 0 && !n.scan.tw) set(n.scan, -1);
    }
    for (const [key, l] of links) {
      const v = st.links[key];
      l.bad = v === 'bad';
      to(l.prog, v === 'ok' ? 1 : v === 'bad' ? 0.6 : 0, ms);
      to(l.head, 0, ms);
    }
    for (const g of st.ghosts) addGhost(g, ms);
    for (const g of ghosts) if (!st.ghosts.some((x) => x.address === g.address)) { to(g.a, 0, ms); to(g.line.prog, 0, ms); }
    packets = [];
  }
  function addGhost({ address, from }, ms) {
    let g = ghosts.find((x) => x.address === address);
    if (!g) {
      const [x, z] = place.ghostAt(address, ghosts.length);
      const A = place.nodes[from];
      const p0 = [A.x, 0, A.z];
      const p2 = [x, 0, z];
      g = { address, from, x, z, a: val(0), line: { p: [p0, V.mix(p0, p2, 0.5), p2], len: Math.hypot(p2[0] - p0[0], p2[2] - p0[2]), prog: val(0), dir: 1 } };
      ghosts.push(g);
      lastLayout = '';
    }
    to(g.a, 1, ms);
    to(g.line.prog, 0.86, ms);
    return g;
  }

  // ---- the packet's journey, hop by hop, exactly as the simulator traced it
  async function play(receipt, lit) {
    settle();
    const token = (playToken += 1);
    const stale = () => disposed || token !== playToken;
    if (reduced() || !scenario) { apply(lit, 0); return; }
    pending = lit;
    const target = nodes.get(receipt.nodeId);
    if (receipt.probe === 'config') {
      set(target.scan, 0);
      to(target.scan, 1, 900, { ease: EASE.inOut });
      to(target.read, 1, 700, { delay: 250 });
      await wait(820);
      if (!stale()) { set(target.scan, -1); pending = null; apply(lit, 400); }
      return;
    }
    const src = nodes.get(scenario.clientId);
    set(src.flare, 1);
    to(src.flare, 0, 700);
    const trail = [];
    for (const h of receipt.hops || []) {
      const dest = nodes.get(h.to);
      if (!dest) { // an address nobody owns
        const g = addGhost({ address: h.to, from: h.from }, 0);
        set(g.a, 0);
        set(g.line.prog, 0);
        await fly(g.line.p, 1, g.line, 0.86, true);
        if (stale()) return;
        to(g.a, 1, 260);
        ring([g.x, 0, g.z], RED);
        await wait(260);
        if (stale()) return;
        continue;
      }
      let l = links.get(linkKey(h.from, h.to));
      if (!l) { l = makeLink(linkKey(h.from, h.to), h.from, h.to); links.set(l.key, l); }
      const dir = l.a === h.from ? 1 : -1;
      l.dir = dir;
      l.bad = !h.ok;
      await fly(l.p, dir, l, h.ok ? 1 : 0.6, !h.ok);
      if (stale()) return;
      if (h.ok) {
        trail.push([l, dir]);
        to(dest.on, 1, 380);
        set(dest.flare, 1);
        to(dest.flare, 0, 900);
        ring([dest.x, 0, dest.z], DAY);
      }
    }
    if (receipt.ok) { // the reply comes home along the same path
      for (const [l, dir] of trail.reverse()) {
        await fly(l.p, -dir, null, 1, false, 0.62);
        if (stale()) return;
      }
      set(src.flare, 1);
      to(src.flare, 0, 700);
    } else {
      const end = endOf(receipt, scenario.clientId);
      const n = end.node && nodes.get(end.node);
      if (n) { to(n.bad, 1, 160); ring([n.x, 0, n.z], RED); }
      await wait(420);
      if (stale()) return;
    }
    pending = null;
    apply(lit, 450);
  }
  function settle() {
    if (!pending) return;
    const r0 = pending;
    pending = null;
    playToken += 1;
    apply(r0, 0);
  }
  async function fly(p, dir, line, upTo, bad, pace = 1) {
    const span = Math.hypot(p[2][0] - p[0][0], p[2][2] - p[0][2]);
    const ms = (210 + span * 62) * pace;
    const k = { p, dir, t: val(0), bad, fade: val(1) };
    packets.push(k);
    to(k.t, upTo, ms, { ease: EASE.inOut });
    if (line) {
      if (line.prog.v < upTo) { set(line.prog, 0.002); to(line.prog, upTo, ms, { ease: EASE.inOut }); }
      if (line.head) { set(line.head, 1); to(line.head, 0, 400, { delay: ms }); }
    }
    await wait(ms);
    to(k.fade, 0, 160);
    setTimeout(() => { packets = packets.filter((x) => x !== k); }, 200);
  }
  function ring(at, col) {
    const p = { at, col, k: val(0.12) };
    pulses.push(p);
    to(p.k, 1, 900);
    setTimeout(() => { pulses = pulses.filter((x) => x !== p); }, 920);
  }

  // ---- events that matter
  function setCoach(on, ms = 900) { to(coach, on ? 1 : 0, ms, { ease: on ? EASE.out : EASE.in }); if (!on) to(spot.narrow, 0, ms); }
  // The coach can only point. The lamp swings to the device the hint names.
  function point(nodeId) {
    const n = nodeId && nodes.get(nodeId);
    if (!n) { to(spot.narrow, 0, 900); centreSpot(900); return; }
    to(spot.x, n.x, 1000, { ease: EASE.inOut });
    to(spot.z, n.z, 1000, { ease: EASE.inOut });
    to(spot.narrow, 1, 1000, { ease: EASE.inOut });
    ring([n.x, 0, n.z], TUNGSTEN);
  }
  // After submit: the server applied the fix to a copy of the network. If the
  // app opened, light runs out from the laptop through what that proves.
  async function outcome(lit) {
    settle();
    const token = (playToken += 1);
    const src = nodes.get(sourceId);
    if (!src) return;
    if (lit.nodes[sourceId].app !== 'open' || reduced()) {
      apply(lit, 250);
      if (lit.nodes[sourceId].app !== 'open' && !reduced()) ring([src.x, 0, src.z], RED);
      return;
    }
    const d = distances(scenario);
    for (const n of nodes.values()) to(n.bad, 0, 300);
    ghosts.forEach((g) => { to(g.a, 0, 400); to(g.line.prog, 0, 400); });
    const last = Math.max(...Object.values(d));
    for (let step = 0; step <= last; step += 1) {
      if (token !== playToken || disposed) return;
      for (const [id, n] of nodes) {
        if (d[id] !== step || (step && !lit.nodes[id].proven)) continue;
        to(n.on, 1, 500);
        set(n.flare, 1);
        to(n.flare, 0, 1400);
        ring([n.x, 0, n.z], DAY);
      }
      for (const [key, l] of links) {
        if (lit.links[key] !== 'ok') { to(l.prog, 0, 400); continue; }
        if (Math.min(d[l.a] ?? 9, d[l.b] ?? 9) !== step) continue;
        l.bad = false;
        if (l.prog.v < 1) l.dir = (d[l.a] ?? 9) <= (d[l.b] ?? 9) ? 1 : -1;
        to(l.prog, 1, 520);
      }
      await wait(340);
    }
    to(house, 1, 1200);
    await wait(700);
    if (token === playToken && !disposed) apply(lit, 500);
  }
  // The set change. The old network sinks through the floor in the dark and a
  // new one rises. `lampOff` plays the coach leaving first.
  async function change(next, { lampOff = false, coachOn = false, portrait = false, onSwap = () => {} } = {}) {
    settle();
    const token = (playToken += 1);
    const stale = () => disposed || token !== playToken;
    if (reduced() || !scenario) { show(next, { coachOn, portrait }); onSwap(); return; }
    swapping = true; // labels belong to the new set, so none are placed until it is up
    to(house, 0, 400);
    if (lampOff) {
      setCoach(false, 1150);
      to(own, 0, 900, { delay: 250 });
      to(glow, 0, 900, { delay: 250 });
      await wait(1450);
      if (stale()) return;
    }
    let i = 0;
    for (const n of nodes.values()) {
      to(n.y, -HEIGHT[n.role] - 0.25, 520, { ease: EASE.in, delay: i * 45 });
      to(n.on, 0, 300); to(n.bad, 0, 200); to(n.read, 0, 200);
      i += 1;
    }
    for (const l of links.values()) to(l.prog, 0, 260);
    ghosts.forEach((g) => { to(g.a, 0, 200); to(g.line.prog, 0, 200); });
    await wait(560 + i * 45);
    if (stale()) return;
    scenario = next;
    sourceId = next.clientId;
    place = layout(next, { portrait });
    makeNodes(-2);
    if (selected && !nodes.has(selected)) selected = null;
    goal = null;
    lastLayout = '';
    swapping = false;
    onSwap();
    let j = 0;
    for (const n of nodes.values()) { to(n.y, 0, 900, { delay: 80 + j * 90 }); j += 1; }
    to(glow, 1, 1200, { delay: 300 });
    to(own, 1, 1000, { delay: 500 });
    setCoach(coachOn, 1000);
    const c = nodes.get(next.clientId);
    to(c.on, 1, 900, { delay: 750 });
    await wait(1200);
  }

  // ---- the evidence map: each skill is a step, lit by how it was shown
  function showSkills(graph, status, { portrait = false, still = false } = {}) {
    playToken += 1;
    pending = null;
    scenario = null;
    sourceId = null;
    selected = null;
    place = skillLayout(graph, { portrait });
    makeNodes(reduced() ? 0 : -1.3);
    set(coach, 0); set(house, 0); set(own, 1); set(glow, 1); set(spot.narrow, 0);
    let i = 0;
    for (const n of nodes.values()) {
      const s = status[n.id];
      to(n.y, 0, 900, { delay: i * 70 });
      to(n.on, s === 'shown' ? 1 : 0, 900, { delay: 500 + i * 110 });
      to(n.bad, s === 'needs' ? 1 : 0, 900, { delay: 500 + i * 110 });
      i += 1;
    }
    for (const l of links.values()) {
      const ok = status[l.a] === 'shown' && status[l.b] === 'shown';
      to(l.prog, ok ? 1 : 0, 900, { delay: 1000 });
    }
    if (still) for (const a of [...live]) set(a, a.tw.to); // same map, new window shape: no second entrance
    fit = null;
    wake();
  }

  function select(id) {
    selected = id;
    for (const [k, n] of nodes) to(n.sel, k === id ? 1 : 0, 220);
  }
  function hover(id) {
    if (id === hovered) return;
    hovered = id;
    for (const [k, n] of nodes) to(n.hov, k === id ? 1 : 0, 160);
  }

  // ---- camera
  const FOV = 0.44;
  const yaw = () => (place && place.areas.length ? -0.2 : 0);
  const pitch = () => (place && place.areas.length ? 0.6 : 0.62);
  function cameraAt(dist, target) {
    const a = yaw() + look.x * 0.035 * look.amount;
    const p = pitch() - look.y * 0.02 * look.amount;
    return V.add(target, [Math.sin(a) * Math.cos(p) * dist, Math.sin(p) * dist, Math.cos(a) * Math.cos(p) * dist]);
  }
  function frameUp() { // distance and lens shift so the set sits inside the free area
    const [w, h] = css;
    const aspect = w / h;
    const pts = [];
    for (const n of Object.values(place.nodes)) {
      const half = FOOT[n.role] * (n.role.startsWith('step') ? 1.06 : 0.72);
      for (const x of [-half, half]) pts.push([n.x + x, 0, n.z + half], [n.x + x, HEIGHT[n.role], n.z - half * 0.6]);
    }
    for (const a of place.areas) pts.push([a.box[0], 0, a.box[1]], [a.box[2], 0, a.box[1]], [a.box[0], 0, a.box[3]], [a.box[2], 0, a.box[3]]);
    const target = [pts.reduce((s, p) => s + p[0], 0) / pts.length, 0.3, pts.reduce((s, p) => s + p[2], 0) / pts.length];
    const free = { w: Math.max(0.2, (2 * (w - insets.left - insets.right)) / w), h: Math.max(0.2, (2 * (h - insets.top - insets.bottom)) / h) };
    const keep = look.x;
    const keepY = look.y;
    look.x = 0;
    look.y = 0;
    const bounds = (d) => {
      const eye = cameraAt(d, target);
      const m = M.mul(M.perspective(FOV, aspect, 0.5, 90), M.lookAt(eye, target));
      let x0 = 9; let x1 = -9; let y0 = 9; let y1 = -9;
      for (const p of pts) {
        const q = project(m, p);
        x0 = Math.min(x0, q[0]); x1 = Math.max(x1, q[0]); y0 = Math.min(y0, q[1]); y1 = Math.max(y1, q[1]);
      }
      return { x0, x1, y0, y1 };
    };
    let lo = 6;
    let hi = 70;
    for (let i = 0; i < 22; i += 1) {
      const mid = (lo + hi) / 2;
      const b = bounds(mid);
      if (b.x1 - b.x0 > free.w || b.y1 - b.y0 > free.h) lo = mid; else hi = mid;
    }
    const b = bounds(hi);
    const cx = (-1 + (2 * insets.left) / w + 1 - (2 * insets.right) / w) / 2;
    const cy = (-1 + (2 * insets.bottom) / h + 1 - (2 * insets.top) / h) / 2;
    look.x = keep;
    look.y = keepY;
    return { dist: hi, target, ox: cx - (b.x0 + b.x1) / 2, oy: cy - (b.y0 + b.y1) / 2 };
  }
  // Glide to the new framing instead of cutting to it. True while still moving.
  function glide(dt) {
    if (!fit || !goal) goal = frameUp();
    if (!fit || reduced()) { fit = goal; return false; }
    const e = 1 - Math.exp(-dt / 150);
    const gap = Math.abs(goal.dist - fit.dist) + 10 * (Math.abs(goal.ox - fit.ox) + Math.abs(goal.oy - fit.oy)) + Math.hypot(...V.sub(goal.target, fit.target));
    if (gap < 0.004) { fit = goal; return false; }
    fit = { dist: fit.dist + (goal.dist - fit.dist) * e, target: V.mix(fit.target, goal.target, e), ox: fit.ox + (goal.ox - fit.ox) * e, oy: fit.oy + (goal.oy - fit.oy) * e };
    return true;
  }
  function project(m, p) {
    const w = m[3] * p[0] + m[7] * p[1] + m[11] * p[2] + m[15];
    return [(m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12]) / w, (m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13]) / w];
  }
  const toCss = (p) => { const q = project(vp, p); return [(q[0] * 0.5 + 0.5) * css[0], (0.5 - q[1] * 0.5) * css[1]]; };

  function rayToFloor(px, py, y = 0) {
    if (!cam || !fit) return null;
    const nx = (px / css[0]) * 2 - 1 - fit.ox;
    const ny = 1 - (py / css[1]) * 2 - fit.oy;
    const f = Math.tan(FOV / 2);
    const z = V.norm(V.sub(fit.target, cam));
    const x = V.norm(V.cross(z, [0, 1, 0]));
    const u = V.cross(x, z);
    const d = V.norm(V.add(z, V.add(V.mul(x, nx * f * (css[0] / css[1])), V.mul(u, ny * f))));
    if (d[1] > -0.02) return null;
    const t = (y - cam[1]) / d[1];
    return { at: V.add(cam, V.mul(d, t)), dir: d };
  }
  function pick(px, py) {
    const ray = rayToFloor(px, py);
    if (!ray) return null;
    let best = null;
    let bt = Infinity;
    for (const n of nodes.values()) {
      const f = FOOT[n.role] * (n.role.startsWith('step') ? 1 : 0.85);
      const lo = [n.x - f, 0, n.z - f * 0.8];
      const hi = [n.x + f, HEIGHT[n.role] + 0.08, n.z + f * 0.8];
      let t0 = -Infinity;
      let t1 = Infinity;
      for (let k = 0; k < 3; k += 1) {
        const a = (lo[k] - cam[k]) / ray.dir[k];
        const b = (hi[k] - cam[k]) / ray.dir[k];
        t0 = Math.max(t0, Math.min(a, b));
        t1 = Math.min(t1, Math.max(a, b));
      }
      if (t0 <= t1 && t0 < bt) { bt = t0; best = n.id; }
    }
    return best;
  }

  // ---- one frame
  function compose(now) {
    const [w, h] = css;
    cam = cameraAt(fit.dist, fit.target);
    const proj = M.perspective(FOV, w / h, 0.5, 90, fit.ox, fit.oy);
    vp = M.mul(proj, M.lookAt(cam, fit.target));

    const c = Math.max(0, coach.v);
    const heat = Math.min(1, c * 1.15);
    const lampCol = V.mul(V.mix(EMBER, TUNGSTEN, heat), c ** 1.5); // a filament reddens as it dies
    const work = V.mul(CHALK, 0.085 * glow.v * (1 - Math.min(1, c) * (1 - spot.narrow.v * 0.5)) + house.v * 0.1); // dim work light, so unlit devices keep their shape
    const kp = [3.4, 9.6, 5.2];
    const aim = [spot.x.v, 0, spot.z.v];
    const kd = V.norm(V.sub(aim, kp));
    const wide = 1 - spot.narrow.v;
    const outer = Math.cos(0.12 + wide * (0.52 + 0.2 * (1 - Math.min(1, c))));
    const inner = Math.cos(0.085 + wide * 0.33);
    const lights = [];
    const beams = [];
    const decals = [];
    const lines = [];
    const objects = [];
    const foot = [];

    // the ghost light: the one lamp a theatre leaves on
    lights.push({ pos: [-9.5, 9, -4], col: CHALK, k: 22 * glow.v, reach: 30 });
    if (torch.k.v > 0.01) lights.push({ pos: [torch.x, 3, torch.z + 1.4], dir: V.norm([0, -3, -1.4]), col: DAY, k: 26 * torch.k.v, reach: 7, cone: 0.42 });

    for (const n of nodes.values()) {
      const step = n.role.startsWith('step');
      const here = n.id === sourceId;
      const on = n.on.v * own.v;
      const y = n.y.v;
      const bad = n.bad.v;
      const tall = HEIGHT[n.role];
      foot.push([n.x, n.z, FOOT[n.role], 0.82 * Math.max(0, 1 + y / tall)]);
      const ch1 = V.add(V.mul(DAY, on * (1.1 + n.flare.v * 2) * (1 - bad)), V.add(V.mul(RED, bad * (step ? 1.5 : 3.4)), [0.012, 0.013, 0.014]));
      let ch2 = V.mul(V.mix(DAY, [1, 1, 1], 0.35), here ? 0.08 + own.v * 0.72 + n.flare.v * 0.5 : 0.004);
      if (here && bad > 0) ch2 = V.mix(ch2, V.add(V.mul(RED, 0.3), [0.07, 0.05, 0.05]), bad * 0.85);
      if (step) ch2 = V.add(V.mul(DAY, on * 0.085), V.add(V.mul(RED, bad * 0.022), [0.006, 0.0065, 0.007]));
      objects.push({
        mesh: meshFor(n.role), model: M.place([n.x, y, n.z], 1, here ? 0.1 : 0),
        emit: new Float32Array([...ZERO, ...ch1, ...ch2, ...V.mul(DAY, n.read.v * 0.6)]),
        scan: [n.scan.v * (tall + 0.1), n.scan.v >= 0 ? 2.4 * Math.sin(Math.min(1, n.scan.v) * Math.PI) ** 0.5 : 0],
        lift: n.hov.v * 0.6 + house.v * 0.1,
        page: here ? (house.v > 0.4 ? 3 : bad > 0.5 ? 2 : 1) : 0,
      });
      if (on > 0.01 && !step) {
        const from = [n.x - 0.5, 6.2, n.z + 2.9]; // from the front, so faces catch it and not only lids
        const axis = V.norm(V.sub([n.x, 0.2, n.z + 0.1], from));
        const reach = Math.hypot(0.5, 6, 2.8);
        lights.push({ pos: from, dir: axis, col: DAY, k: (here ? 130 : 165) * on * (1 + n.flare.v * 0.7), reach: 12, cone: 0.215 });
        if (y > -0.2) beams.push({ model: M.aim(from, axis, reach * 0.2, reach), col: DAY, a: (0.034 + n.flare.v * 0.06) * on });
      }
      if (step && on > 0.01) lights.push({ pos: [n.x, 0.3, n.z + 1.5], col: DAY, k: 0.45 * on, reach: 3 });
      if (bad > 0.01) lights.push({ pos: [n.x + 0.1, step ? tall + 0.2 : 0.34, n.z + (step ? 1.3 : 0.95)], col: RED, k: (step ? 0.45 : 1.5) * bad, reach: 3.4 });
      if (n.sel.v > 0.01) decals.push({ kind: 0, at: [n.x, 0, n.z + 0.06], size: 1.18 + (1 - n.sel.v) * 0.3, col: V.mul(CHALK, 0.42), a: n.sel.v });
    }
    for (const l of links.values()) {
      const A = nodes.get(l.a);
      if (!A) continue;
      const quiet = Math.max(0, 1 + A.y.v);
      const warm = c * 0.1;
      lines.push({ p: l.p, w: 0.032, len: l.len, prog: l.prog.v, dir: l.dir, base: (0.035 + warm) * quiet, col: l.bad ? V.mul(RED, 1.2) : V.mul(DAY, 1.0 * Math.max(0.2, own.v)), glow: 1, head: l.head.v });
    }
    for (const g of ghosts) {
      lines.push({ p: g.line.p, w: 0.032, len: g.line.len, prog: g.line.prog.v, dir: 1, base: 0, col: V.mul(RED, 1.2), glow: 1, head: 0 });
      decals.push({ kind: 2, at: [g.x, 0, g.z], size: 0.42, col: V.mul(RED, 1.1), a: g.a.v });
      if (g.a.v > 0.01) lights.push({ pos: [g.x, 0.5, g.z], col: RED, k: 0.7 * g.a.v, reach: 2.4 });
    }
    for (const p of pulses) decals.push({ kind: 1, at: p.at, size: 2.2, col: V.mul(p.col, 1.1), a: 1, k: p.k.v });
    for (const k of packets) {
      const t = k.dir > 0 ? k.t.v : 1 - k.t.v;
      const at = along(k.p, t);
      const col = k.bad && k.t.v > 0.5 ? V.mix(DAY, RED, Math.min(1, (k.t.v - 0.5) * 4)) : DAY;
      const f = k.fade.v;
      objects.push({ mesh: bead, model: M.place([at[0], 0.13, at[2]], Math.max(0.001, f)), emit: new Float32Array([...ZERO, ...V.mul(V.mix(col, [1, 1, 1], 0.45), 7 * f), ...ZERO, ...ZERO]), scan: [0, 0], lift: 0 });
      lights.push({ pos: [at[0], 0.5, at[2]], col, k: 2.6 * f, reach: 3.6 });
    }
    if (c > 0.02) beams.push({ model: M.aim(kp, kd, Math.tan(0.46 - spot.narrow.v * 0.36) * V.dot(V.sub(aim, kp), kd), V.dot(V.sub(aim, kp), kd)), col: lampCol, a: 0.03 + spot.narrow.v * 0.085 });

    // brightest lights first: the shader reads a fixed number
    lights.sort((p, q) => q.k - p.k);
    const keyVP = M.mul(M.perspective(1.34, 1, 2, 24), M.lookAt(kp, aim));
    return {
      vp, cam, objects, lines, decals, beams, foot, lights: lights.slice(0, 14), time: (now / 1000) % 600,
      areas: place.areas.map((a) => a.box),
      key: { on: true, pos: kp, dir: kd, col: V.add(V.mul(lampCol, 8.2 + spot.narrow.v * 4.5), V.mul(work, 15)), cos: [outer, inner], vp: keyVP },
      envA: V.add(V.mul(CHALK, 0.04 + 0.02 * glow.v + house.v * 0.07), V.mul(lampCol, 0.17)),
      envB: V.add(V.mul(CHALK, 0.5 * (0.2 + 0.8 * glow.v)), V.mul(DAY, house.v * 0.6)),
      scanCol: DAY, bg: BG, exposure: 1.12,
    };
  }
  const bead = (() => { const b = new MeshBuilder(); b.disc([0, 0, 0], 0.085, 0.17, 0.0849, STATUS, false, 20); return r.mesh(b); })();

  // ---- loop: draws only while something is changing
  let raf = 0;
  let prev = 0;
  let scale = 1;
  let tier = 0;
  let running = false; // the last frame asked for this one, so the gap between them is real
  const stats = { frames: 0, ms: [], tier: 0 };
  function wake() { if (!raf && !disposed && css[0]) raf = requestAnimationFrame(tick); }
  function tick(now) {
    raf = 0;
    if (disposed || !place || !canvas.isConnected || !css[0]) return;
    const dt = Math.min(50, now - prev || 16);
    const streak = running && now - prev < 120;
    prev = now;
    stepTweens(now);
    let moving = live.size > 0 || packets.length > 0 || pulses.length > 0;
    const ease = 1 - Math.exp(-dt / 70);
    for (const [k, t] of [['x', 'tx'], ['z', 'tz']]) { const d = torch[t] - torch[k]; torch[k] += d * ease; if (Math.abs(d) > 0.004 && torch.k.v > 0.01) moving = true; }
    if (look.amount) {
      const e2 = 1 - Math.exp(-dt / 260);
      for (const [k, t] of [['x', 'tx'], ['y', 'ty']]) { const d = look[t] - look[k]; look[k] += d * e2; if (Math.abs(d) > 0.003) moving = true; }
    }
    if (glide(dt)) moving = true;
    try {
      r.draw(compose(now), { reflect: tier < 2 });
    } catch (err) { // a driver that rejects a shader gets the flat diagram, not a blank stage
      console.warn('3D view unavailable:', err.message);
      dispose();
      onLost();
      return;
    }
    stats.frames += 1;
    layoutLabels();
    if (streak) adapt(dt);
    running = moving;
    if (moving) wake();
  }
  // Step the picture down, never the interaction, when frames run long.
  function adapt(dt) {
    stats.ms.push(dt);
    if (stats.ms.length < 45) return;
    const sorted = [...stats.ms].sort((a, b) => a - b);
    const mid = sorted[Math.floor(sorted.length / 2)];
    stats.median = mid;
    stats.ms = [];
    if (mid > 24 && tier < 3) {
      tier += 1;
      stats.tier = tier;
      if (tier === 1) scale = 0.78;
      if (tier === 2) r.setSamples(2);
      if (tier === 3) scale = 0.6;
      resolution();
    }
  }
  function layoutLabels() {
    if (swapping) return;
    const key = `${cam.map((v) => v.toFixed(3)).join()}|${css.join()}|${fit.ox.toFixed(3)}|${fit.oy.toFixed(3)}|${ghosts.length}`;
    if (key === lastLayout) return;
    lastLayout = key;
    const out = { nodes: {}, areas: [], ghosts: [] };
    for (const n of nodes.values()) {
      const step = n.role.startsWith('step');
      const p = step ? toCss([n.x, HEIGHT[n.role], n.z]) : toCss([n.x, 0, n.z + FOOT[n.role] * 0.82 + 0.1]);
      out.nodes[n.id] = { x: p[0], y: p[1] };
    }
    for (const a of place.areas) {
      const p = toCss([a.box[0] + 0.16, 0, a.box[3]]);
      const q = toCss([a.box[2], 0, a.box[3]]);
      out.areas.push({ kind: a.kind, cidr: a.cidr, left: { x: p[0], y: p[1] }, right: { x: q[0], y: q[1] } });
    }
    for (const g of ghosts) { const p = toCss([g.x, 0, g.z + 0.45]); out.ghosts.push({ address: g.address, x: p[0], y: p[1] }); }
    onLayout(out);
  }

  function size(w, h) {
    css = [w, h];
    if (!w || !h) return;
    resolution();
    fit = null;
    lastLayout = '';
    wake();
  }
  function resolution() {
    const [w, h] = css;
    const dpr = Math.min(1.75, globalThis.devicePixelRatio || 1);
    let s = dpr * scale;
    const cap = 2.3e6; // about 1920 x 1200
    if (w * h * s * s > cap) s = Math.sqrt(cap / (w * h));
    r.resize(w * s, h * s);
  }

  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); if (!disposed) { dispose(); onLost(); } });

  function dispose() {
    disposed = true;
    playToken += 1;
    if (raf) cancelAnimationFrame(raf);
    live.clear();
    r.dispose();
  }

  return {
    show, play, change, outcome, setCoach, point, select, hover, pick, showSkills, size, dispose, wake, stats,
    light: (lit) => { settle(); apply(lit, 400); },
    setInsets(next) { if (JSON.stringify(next) !== JSON.stringify(insets)) { insets = next; goal = null; wake(); } },
    // Pointer light: the learner carries their own lamp.
    pointer(px, py) {
      if (px == null) { if (torch.on) { torch.on = false; to(torch.k, 0, 500); } look.tx = 0; look.ty = 0; wake(); return; }
      const hit = rayToFloor(px, py);
      if (hit) { torch.tx = Math.max(-12, Math.min(12, hit.at[0])); torch.tz = Math.max(-9, Math.min(7, hit.at[2])); if (!torch.on) { torch.on = true; torch.x = torch.tx; torch.z = torch.tz; to(torch.k, 1, 400); } }
      look.tx = (px / css[0]) * 2 - 1;
      look.ty = (py / css[1]) * 2 - 1;
      wake();
    },
    setParallax(v) { look.amount = reduced() ? 0 : v; },
  };
}
