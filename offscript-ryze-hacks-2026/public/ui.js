// Stateless DOM pieces. All text goes in with textContent, never as HTML.
// Inline style attributes are blocked by our own security policy on purpose,
// so measured values are set through the style object instead.
import { layout, skillLayers } from './model.js';

const SVGNS = 'http://www.w3.org/2000/svg';

export function el(tag, attrs = {}, ...kids) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k === 'class') n.className = v;
    else if (k === 'text') n.textContent = v;
    else if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
    else n.setAttribute(k, v === true ? '' : v);
  }
  add(n, kids);
  return n;
}
export function svg(tag, attrs = {}, ...kids) {
  const n = document.createElementNS(SVGNS, tag);
  for (const [k, v] of Object.entries(attrs)) if (v != null && v !== false) n.setAttribute(k, v);
  add(n, kids);
  return n;
}
function add(n, kids) {
  for (const kid of kids.flat(3)) if (kid != null && kid !== false) n.append(kid instanceof Node ? kid : document.createTextNode(String(kid)));
}

// Replace a region's content but keep the keyboard where it was.
export function fill(region, ...kids) {
  const active = document.activeElement;
  const key = active && region.contains(active) ? active.getAttribute('data-f') : null;
  const list = region.querySelector('[data-scroll]');
  const top = list ? list.scrollTop : 0;
  region.replaceChildren();
  add(region, kids);
  const again = region.querySelector('[data-scroll]');
  if (again && top) again.scrollTop = top;
  if (key) {
    const next = [...region.querySelectorAll('[data-f]')].find((n) => n.getAttribute('data-f') === key);
    if (next) next.focus({ preventScroll: true });
  }
}

// ---------- flat diagram (2D) ----------
// The same floor plan seen from above. Used when 3D is off or unavailable, in
// print, and small on the landing page.
const S = 46;
const GLYPH = {
  client: () => [svg('rect', { x: -22, y: -18, width: 44, height: 28, rx: 2 }), svg('rect', { class: 'in', x: -17, y: -13, width: 34, height: 18 }), svg('path', { d: 'M-28 14 H28 L24 19 H-24 Z' })],
  router: () => [svg('rect', { x: -29, y: -11, width: 58, height: 22, rx: 3 }), svg('path', { class: 'ln', d: 'M-18 -11 V-22 M18 -11 V-22 M-19 2 H4' })],
  resolver: () => [svg('circle', { r: 20 }), svg('circle', { class: 'in', r: 12 }), svg('circle', { r: 4 })],
  server: () => [svg('rect', { x: -17, y: -23, width: 34, height: 46, rx: 2 }), svg('path', { class: 'ln', d: 'M-11 -13 H6 M-11 -4 H6 M-11 5 H6 M-11 14 H6' })],
  device: () => [svg('rect', { x: -24, y: -15, width: 48, height: 30, rx: 3 }), svg('rect', { class: 'in', x: -14, y: 4, width: 28, height: 16 })],
};

export function plan(sc, lit, { selected = null, coach = false, mini = false, onpick = null } = {}) {
  const L = layout(sc);
  const x0 = Math.min(...L.areas.map((a) => a.box[0])) - 0.35;
  const X = (x) => (x - x0) * S;
  const Y = (z) => (z + 3.55) * S;
  const W = (6.75 - x0) * S;
  const H = (mini ? 7.1 : 7.75) * S;
  const out = svg('svg', {
    class: `topo${mini ? ' mini' : ''}${coach ? ' coach-lit' : ''}`, viewBox: `0 0 ${W} ${H}`,
    role: mini ? null : 'img', 'aria-hidden': mini ? 'true' : null,
    'aria-label': mini ? null : `Diagram of ${sc.nodes.length} devices. The same devices are listed as buttons.`,
  });
  for (const a of L.areas) {
    const [l, t, r, b] = [X(a.box[0]), Y(a.box[1]), X(a.box[2]), Y(a.box[3])];
    const o = 7;
    out.append(svg('path', { class: 'tape', d: `M${l - o} ${t}H${r + o}M${l - o} ${b}H${r + o}M${l} ${t - o}V${b + o}M${r} ${t - o}V${b + o}` }));
    if (!mini) out.append(svg('text', { class: 'area', x: l + 2, y: b + 19 }, a.kind === 'home' ? 'Your network' : 'Remote network'), svg('text', { class: 'area ip', x: l + 2, y: b + 35 }, a.cidr));
  }
  for (const l of L.links) {
    const a = L.nodes[l.a];
    const b = L.nodes[l.b];
    const st = lit.links[l.key];
    out.append(svg('line', { class: `edge${st === 'ok' ? ' hop-ok' : st === 'bad' ? ' hop-bad' : ''}`, x1: X(a.x), y1: Y(a.z), x2: X(b.x), y2: Y(b.z) }));
  }
  lit.ghosts.forEach((g, i) => {
    const a = L.nodes[g.from];
    const [gx, gz] = L.ghostAt(g.address, i);
    const [x, y] = [X(gx), Y(gz)];
    out.append(svg('line', { class: 'edge hop-bad', x1: X(a.x), y1: Y(a.z), x2: x, y2: y }), svg('path', { class: 'cross', d: `M${x - 9} ${y - 9}L${x + 9} ${y + 9}M${x + 9} ${y - 9}L${x - 9} ${y + 9}` }));
    if (!mini) out.append(svg('text', { class: 'ip bad', x, y: y + 26, 'text-anchor': 'middle' }, `${g.address}: no answer`));
  });
  for (const n of sc.nodes) {
    const p = L.nodes[n.id];
    const st = lit.nodes[n.id];
    const g = svg('g', { class: `node${st.reached || st.proven ? ' on' : ''}${st.read ? ' read' : ''}${st.stopped || st.app === 'closed' ? ' bad' : ''}${selected === n.id ? ' selected' : ''}`, transform: `translate(${X(p.x)},${Y(p.z)})`, 'aria-hidden': 'true' }, svg('rect', { class: 'hit', x: -44, y: -30, width: 88, height: 84 }), GLYPH[n.role]());
    if (!mini) g.append(svg('text', { class: 'name', y: 39, 'text-anchor': 'middle' }, n.label)); // addresses are on the buttons below
    if (selected === n.id) g.append(svg('path', { class: 'spike', d: 'M-40 -20V-30H-30M30 -30H40V-20M40 18V28H30M-30 28H-40V18' }));
    if (onpick) g.addEventListener('click', () => onpick(n.id));
    out.append(g);
  }
  return out;
}

// ---------- scores ----------
export const PARTS = [['diagnosis', 'Diagnosis', 30], ['evidence', 'Evidence', 30], ['correction', 'Fix', 25], ['prediction', 'Prediction', 15]];

// One attempt as a 100-point bar, cut where the rubric cuts it.
export function slots(parts, light) {
  return el('div', { class: `slots ${light}`, 'aria-hidden': 'true' }, PARTS.map(([k, , max]) => {
    const got = parts ? parts[k] : null;
    const bar = el('span', { class: 'lit' });
    bar.style.width = `${((got || 0) / max) * 100}%`;
    const s = el('span', { class: `slot${got == null ? ' none' : ''}` }, bar, el('b', {}, got == null ? '–' : got));
    s.style.flexGrow = max;
    return s;
  }));
}
export function slotHead() {
  return el('div', { class: 'slots head', 'aria-hidden': 'true' }, PARTS.map(([, label, max]) => {
    const s = el('span', { class: 'slot' }, label, el('i', {}, max));
    s.style.flexGrow = max;
    return s;
  }));
}

export function resultTable(result) {
  return el('table', { class: 'why' },
    el('thead', {}, el('tr', {}, el('th', { scope: 'col' }, 'Part'), el('th', { scope: 'col' }, 'Score'), el('th', { scope: 'col' }, 'Why'))),
    el('tbody', {}, PARTS.map(([k, label, max]) => el('tr', {},
      el('th', { scope: 'row' }, label),
      el('td', { class: 'num' }, result.parts[k] == null ? 'not attempted' : `${result.parts[k]} / ${max}`),
      el('td', {}, el('ul', { class: 'reasons' }, result.reasons.filter((r) => r.part === k).map((r) => el('li', {}, r.text))))))));
}

// ---------- skills ----------
export const SKILL_STATE = { 'demonstrated in this attempt': 'shown', 'needs practice': 'needs', 'not tested': 'none' };
export const STATUS_MARK = { 'demonstrated in this attempt': '✓ shown on your own', 'needs practice': '! needs practice', 'not tested': '– not tested' };

function wrap(text, max = 24) {
  const lines = [''];
  for (const w of text.split(' ')) {
    if ((lines[lines.length - 1] + w).length > max && lines[lines.length - 1]) lines.push('');
    lines[lines.length - 1] += `${lines[lines.length - 1] ? ' ' : ''}${w}`;
  }
  return lines;
}

export function skillDag(rep) {
  const layers = skillLayers(rep.skillGraph).reverse(); // the goal at the top, its foundations below
  const W = 690;
  const H = layers.length * 112 + 10;
  const pos = {};
  layers.forEach((layer, li) => layer.forEach((s, i) => { pos[s.id] = { x: (W / layer.length) * (i + 0.5), y: 52 + li * 112 }; }));
  const g = svg('svg', { class: 'dag', viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': 'Skill graph. The same information is in the table below.' });
  for (const [a, b] of rep.skillGraph.edges) g.append(svg('line', { class: `edge${SKILL_STATE[rep.skillsTransfer[a]] === 'shown' && SKILL_STATE[rep.skillsTransfer[b]] === 'shown' ? ' hop-ok' : ''}`, x1: pos[a].x, y1: pos[a].y - 36, x2: pos[b].x, y2: pos[b].y + 36 }));
  for (const s of rep.skillGraph.skills) {
    const st = rep.skillsTransfer[s.id];
    const p = pos[s.id];
    g.append(svg('g', { class: `s-${SKILL_STATE[st]}`, transform: `translate(${p.x},${p.y})` },
      svg('rect', { x: -104, y: -36, width: 208, height: 72 }),
      wrap(s.label, 24).map((t, i) => svg('text', { x: -94, y: -15 + i * 16 }, t)),
      svg('text', { class: 'st', x: -94, y: 26 }, STATUS_MARK[st])));
  }
  return g;
}

export function skillTable(rep) {
  return el('table', {},
    el('caption', { class: 'visually-hidden' }, 'Skill status in baseline and transfer'),
    el('thead', {}, el('tr', {}, el('th', { scope: 'col' }, 'Skill'), el('th', { scope: 'col' }, 'Baseline (alone)'), el('th', { scope: 'col' }, 'Transfer (alone, new network)'))),
    el('tbody', {}, rep.skillGraph.skills.map((s) => el('tr', {},
      el('th', { scope: 'row' }, s.label),
      el('td', { class: `is-${SKILL_STATE[rep.skillsBaseline[s.id]]}` }, STATUS_MARK[rep.skillsBaseline[s.id]]),
      el('td', { class: `is-${SKILL_STATE[rep.skillsTransfer[s.id]]}` }, STATUS_MARK[rep.skillsTransfer[s.id]])))));
}
