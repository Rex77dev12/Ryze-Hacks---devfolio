// OFFSCRIPT front end. Plain JavaScript modules, no build step. The browser
// never holds the answer key: it shows observations and sends choices.
//
//   app.js     state, server calls, the four views (this file)
//   ui.js      stateless DOM pieces, including the flat diagram
//   model.js   pure functions: where things stand, what has been proven
//   stage.js   the 3D stage     gl.js  its renderer     cursor.js  the lens
import { el, fill, plan, slots, slotHead, resultTable, skillDag, skillTable, PARTS, SKILL_STATE, STATUS_MARK } from './ui.js';
import { litState, afterSubmit, stateText, outcomeOf, signed, nextStep, tourStep } from './model.js';

const $main = document.getElementById('main');
const $status = document.getElementById('status');
const $stepper = document.getElementById('stepper');
const $tour = document.getElementById('tour');
const root = document.documentElement;

const state = {
  config: null,
  session: null,
  report: null,
  selectedNode: null,
  cited: new Set(),
  answer: { diagnosisId: null, changeIds: new Set(), predictionId: null },
  previews: {},
  tab: 'evidence',
  question: '',
  style: 'brief',
  confirming: false,
  showSwitch: false,
  busy: false,
  scenarioId: null,
};

const rid = () => (crypto.randomUUID ? crypto.randomUUID().replaceAll('-', '') : String(Date.now()) + Math.random().toString(36).slice(2));
const reducedMotion = () => root.classList.contains('motion-reduce') || matchMedia('(prefers-reduced-motion: reduce)').matches;

let statusTimer = 0;
function say(msg, { error = false, quiet = false } = {}) {
  $status.textContent = msg;
  $status.classList.toggle('error', error);
  $status.classList.toggle('show', !quiet);
  clearTimeout(statusTimer);
  if (!quiet && !error) statusTimer = setTimeout(() => $status.classList.remove('show'), 4500);
}

// ---------- server ----------
async function api(method, path, body) {
  const res = await fetch(path, {
    method,
    credentials: 'same-origin',
    headers: { 'content-type': 'application/json', 'x-requested-with': 'offscript' },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (res.status === 204) return null;
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.message || `Request failed (${res.status})`);
    err.status = res.status;
    err.code = data.error;
    throw err;
  }
  return data;
}

async function run(fn, busyMsg) {
  if (state.busy) return;
  state.busy = true;
  root.classList.add('busy');
  if (busyMsg) say(busyMsg);
  else $status.classList.remove('show', 'error');
  try {
    await fn();
    if (busyMsg && $status.textContent === busyMsg) $status.classList.remove('show');
  } catch (e) {
    if (e.code === 'stale_revision' || e.code === 'wrong_scenario') {
      await refresh();
      say(`${e.message} Your session was reloaded.`, { error: true });
    } else if (e.status === 401) {
      state.session = null;
      render();
      say('Your session has ended. Start the lab again.', { error: true });
    } else if (e instanceof TypeError) say('The server did not answer. Check that it is running, then try again.', { error: true });
    else say(e.message, { error: true });
  } finally {
    state.busy = false;
    root.classList.remove('busy');
  }
}

function adopt(session) {
  const prev = state.session;
  state.session = session;
  const sid = session && session.scenario ? session.scenario.id : null;
  if (sid !== state.scenarioId) {
    state.scenarioId = sid;
    state.selectedNode = session && session.scenario ? session.scenario.clientId : null;
    state.cited = new Set();
    state.answer = { diagnosisId: null, changeIds: new Set(), predictionId: null };
    state.previews = {};
    state.tab = 'evidence';
    state.question = '';
    state.confirming = false;
  }
  if (prev && prev.phase === 'practice' && session.phase === 'transfer') state.showSwitch = true;
}

async function refresh() {
  try {
    const data = await api('GET', '/api/session');
    adopt(data.session);
  } catch {
    state.session = null;
  }
  render();
}

// ---------- display settings ----------
const PREF_KEY = 'offscript-prefs';
const PREF_DEFAULTS = { text: 'standard', contrast: 'standard', motion: 'system', view: 'stage', pointer: 'lens' };
let prefs = PREF_DEFAULTS;
function loadPrefs() {
  let p = { ...PREF_DEFAULTS };
  try { p = { ...p, ...JSON.parse(localStorage.getItem(PREF_KEY) || '{}') }; } catch { /* ignore */ }
  return p;
}
function applyPrefs(p) {
  prefs = p;
  const h = root.classList;
  h.toggle('text-large', p.text === 'large');
  h.toggle('contrast-high', p.contrast === 'high');
  h.toggle('motion-reduce', p.motion === 'reduce');
  for (const [k, v] of Object.entries(p)) {
    const input = document.querySelector(`#prefs input[name="${k}"][value="${v}"]`);
    if (input) input.checked = true;
  }
}
function initPrefs() {
  applyPrefs(loadPrefs());
  const toggle = document.getElementById('prefs-toggle');
  const panel = document.getElementById('prefs');
  const open = (v) => { panel.hidden = !v; toggle.setAttribute('aria-expanded', String(v)); };
  toggle.addEventListener('click', () => open(panel.hidden));
  panel.addEventListener('keydown', (e) => { if (e.key === 'Escape') { open(false); toggle.focus(); } });
  panel.addEventListener('change', (e) => {
    const next = { ...loadPrefs(), [e.target.name]: e.target.value };
    try { localStorage.setItem(PREF_KEY, JSON.stringify(next)); } catch { /* ignore */ }
    const viewChanged = next.view !== prefs.view || next.motion !== prefs.motion;
    applyPrefs(next);
    if (viewChanged) set.reset();
    if (cursor) cursor.refresh();
  });
}

// ---------- the set: one 3D stage (or flat diagram) shared by every view ----------
// It is a single element that moves between views, so the network you practised
// on is physically the one that leaves when the coach does.
const set = {
  el: el('div', { class: 'set' }),
  view: el('div', { class: 'set-view' }),
  tags: el('div', { class: 'tags', 'aria-hidden': 'true' }),
  list: el('ul', { class: 'devices', 'aria-label': 'Devices' }),
  stage: null,
  loading: false,
  failed: false,
  scene: null,
  shown: null,
  pos: null,

  can3d() { return prefs.view === 'stage' && !set.failed && typeof WebGL2RenderingContext !== 'undefined'; },

  async boot() {
    if (set.stage || set.loading || !set.can3d()) return;
    set.loading = true;
    const canvas = el('canvas', { 'aria-hidden': 'true' });
    set.view.prepend(canvas);
    let made = null;
    try {
      const { createStage } = await import('./stage.js');
      made = createStage(canvas, { reduced: reducedMotion, onLayout: set.place, onLost: () => { set.failed = true; set.reset(); } });
    } catch (e) { console.warn('3D view unavailable:', e.message); }
    set.loading = false;
    if (!made || !set.can3d()) { // no usable graphics: the flat diagram does the whole job
      if (made) made.dispose(); else set.failed = true;
      canvas.remove();
      set.draw();
      return;
    }
    set.stage = made;
    root.classList.add('has-stage');
    canvas.addEventListener('click', (e) => { const id = set.scene && set.scene.onpick && made.pick(...local(e)); if (id) set.scene.onpick(id); });
    set.shown = null;
    set.w = 0; // a new renderer has not been told its size yet
    set.measure();
    set.draw();
  },
  reset() {
    if (set.stage) set.stage.dispose();
    set.stage = null;
    set.shown = null;
    root.classList.remove('has-stage');
    const c = set.view.querySelector('canvas');
    if (c) c.remove();
    set.draw();
    set.boot();
  },

  // scene: { kind:'network', id, scenario, lit, coach, lampOff, select, onpick, labels, point } or { kind:'skills', report }
  use(scene) { set.scene = scene; set.draw(); set.boot(); },

  draw() {
    const s = set.scene;
    if (!s) return;
    const flat = !set.stage;
    set.el.classList.toggle('flat', flat);
    set.view.querySelectorAll('svg').forEach((n) => n.remove());
    if (s.labels === 'buttons') set.el.append(set.list); else set.list.remove();
    if (s.kind === 'skills') {
      const tall = set.isTall();
      if (flat) { set.tags.replaceChildren(); if (!set.loading) set.view.append(skillDag(s.report)); } else if (set.shown !== s.id || set.tall !== tall) {
        set.tags.replaceChildren();
        const still = set.arrived === s.id;
        set.arrived = set.shown = s.id;
        set.tall = tall;
        set.kind = 'skills';
        const st = s.report.skillsTransfer;
        set.pos = null;
        set.stage.showSkills(s.report.skillGraph, Object.fromEntries(Object.entries(st).map(([k, v]) => [k, SKILL_STATE[v]])), { portrait: tall, still });
        set.tags.append(...s.report.skillGraph.skills.map((k) => el('span', { class: `tag-skill is-${SKILL_STATE[st[k.id]]}`, 'data-id': k.id }, k.label, el('em', {}, st[k.id] === 'demonstrated in this attempt' ? ['✓ shown', el('span', { class: 'more' }, ' on your own')] : STATUS_MARK[st[k.id]]))));
      }
      set.measure();
      return;
    }
    const lit = s.lit;
    if (flat) {
      set.tags.replaceChildren();
      if (!set.loading) set.view.append(plan(s.scenario, lit, { selected: s.select, coach: s.coach, onpick: s.onpick }));
    } else {
      const tall = set.isTall();
      const opts = { lit, coachOn: s.coach, portrait: tall };
      if (set.shown !== s.id || set.tall !== tall) {
        if (set.shown && set.shown !== s.id && set.kind === 'network') {
          const id = s.id;
          const arrived = () => set.el.classList.remove('changing');
          set.el.classList.add('changing');
          set.stage.change(s.scenario, { lampOff: s.lampOff, coachOn: s.coach, portrait: tall, onSwap: arrived }).then(() => { arrived(); if (set.shown === id && set.stage) { set.stage.light(set.scene.lit); set.stage.select(set.scene.select || null); set.stage.point(set.scene.point || null); } });
        } else set.stage.show(s.scenario, opts);
        set.tall = tall;
        set.pos = null;
        set.fitted = false;
        set.lastLit = JSON.stringify(lit);
      } else if (JSON.stringify(lit) !== set.lastLit) set.stage.light(lit);
      set.shown = s.id;
      set.lastLit = JSON.stringify(lit);
      set.stage.select(s.select || null);
      if (set.pointing !== s.point) { set.pointing = s.point; set.stage.point(s.point || null); }
      set.stage.setParallax(s.onpick ? 0 : 1);
    }
    set.kind = 'network';
    set.labels(s, lit, flat);
    set.measure();
  },

  // The caller is about to animate to this state, so drawing must not jump there.
  expect(lit) { set.lastLit = JSON.stringify(lit); },

  labels(s, lit, flat) {
    const body = (n) => [el('strong', {}, n.label), el('span', { class: 'ip' }, n.addresses.map((a) => el('span', {}, a))), el('span', { class: `st${tone(lit.nodes[n.id])}` }, stateText(s.scenario, n.id, lit.nodes[n.id]))];
    if (s.labels === 'buttons') {
      fill(set.list, s.scenario.nodes.map((n) => el('li', { 'data-id': n.id },
        el('button', { type: 'button', 'data-id': n.id, 'data-f': `dev-${n.id}`, 'data-cursor': 'device', 'aria-pressed': String(s.select === n.id), onclick: () => s.onpick(n.id), onpointerenter: () => set.stage && set.stage.hover(n.id), onpointerleave: () => set.stage && set.stage.hover(null) },
          el('span', { class: 'role' }, n.role, el('span', { class: 'visually-hidden' }, ': ')), body(n)))));
    }
    if (!flat) {
      const areas = s.scenario.nodes.length ? ['home', 'remote'].map((k) => el('span', { class: 'tag-area', 'data-area': k })) : [];
      const names = s.labels === 'buttons' ? s.scenario.nodes.map((n) => el('span', { class: 'tag-name', 'data-id': n.id }, n.label)) : s.labels === 'tags' ? s.scenario.nodes.map((n) => el('span', { class: 'tag-name always', 'data-id': n.id }, n.label)) : [];
      const ghosts = lit.ghosts.map((g) => el('span', { class: 'tag-ghost', 'data-address': g.address }, g.address, el('em', {}, 'no answer')));
      set.tags.replaceChildren(...areas, ...names, ...ghosts);
    }
    if (set.pos) { set.place(set.pos); set.fitLabels(); } // same frame, so a crowded label never flashes
  },

  // The stage reports where things are on screen; the labels are real buttons.
  place(pos) {
    set.pos = pos;
    const w = set.view.clientWidth;
    const put = (n, p, half = 0) => { if (n && p) n.style.transform = `translate(${Math.round(half ? Math.max(half, Math.min(w - half, p.x)) : p.x)}px, ${Math.round(p.y)}px)`; };
    for (const li of set.list.children) put(li, pos.nodes[li.getAttribute('data-id')], 70);
    for (const t of set.tags.children) {
      if (t.hasAttribute('data-id')) put(t, pos.nodes[t.getAttribute('data-id')], 46);
      else if (t.hasAttribute('data-address')) put(t, pos.ghosts.find((g) => g.address === t.getAttribute('data-address')));
      else { const a = pos.areas.find((x) => x.kind === t.getAttribute('data-area')); t.hidden = !a; if (a) { t.replaceChildren(a.kind === 'home' ? 'Your network' : 'Remote network', el('span', {}, a.cidr)); const side = set.tall ? (a.kind === 'home' ? 'left' : 'beside') : a.kind === 'home' ? 'right' : 'left'; t.setAttribute('data-side', side); const at = side === 'left' ? a.left : a.right; put(t, side === 'right' ? at : { x: Math.min(at.x, w - t.offsetWidth - 18), y: at.y }); } }
    }
    if (!set.fitted) { set.fitted = true; set.fitLabels(); }
    clearTimeout(set.fitTimer);
    set.fitTimer = setTimeout(set.fitLabels, 90);
  },

  // Crowded stage: keep names and states, tuck addresses away. The selected
  // device's address is always in the bar below, and screen readers get them all.
  // A "no answer" mark or a network range steps aside for a device's label, or
  // hides if there is no room; the caption and the device bar still say both.
  fitLabels() {
    const box = (n) => n.getBoundingClientRect();
    const hit = (a, b) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > 3 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 3;
    const floating = set.list.isConnected && getComputedStyle(set.list).position === 'absolute';
    set.list.classList.remove('compact');
    const buttons = floating ? [...set.list.querySelectorAll('button')] : [];
    const boxes = buttons.map(box);
    if (boxes.some((a, i) => boxes.slice(i + 1).some((b) => hit(a, b)))) set.list.classList.add('compact');
    const taken = [...buttons, ...set.tags.querySelectorAll('.tag-name')].map(box);
    const marks = [...set.tags.querySelectorAll('.tag-ghost'), ...set.tags.querySelectorAll('.tag-area')];
    for (const t of marks) { t.classList.remove('gives-way'); t.style.marginLeft = ''; }
    for (const t of marks) {
      const b = box(t);
      const at = (dx) => ({ left: b.left + dx, right: b.right + dx, top: b.top, bottom: b.bottom });
      const inWay = taken.filter((x) => hit(x, b));
      const moves = [Math.min(...inWay.map((x) => x.left)) - b.right - 4, Math.max(...inWay.map((x) => x.right)) - b.left + 4];
      const dx = inWay.length ? moves.sort((m, n) => Math.abs(m) - Math.abs(n)).find((m) => Math.abs(m) < 56 && !taken.some((x) => hit(x, at(m)))) : 0;
      if (dx === undefined) { t.classList.add('gives-way'); continue; }
      if (dx) t.style.marginLeft = `${Math.round(dx)}px`;
      taken.push(at(dx));
    }
  },

  isTall: () => set.view.clientWidth > 0 && set.view.clientWidth < 640 && set.view.clientHeight > set.view.clientWidth * 0.85,

  // Tell the stage how much of its picture is covered by text.
  measure() {
    if (!set.stage || !set.el.isConnected) return;
    const box = set.view.getBoundingClientRect();
    if (!box.width) return;
    const inset = { left: 34, right: 34, top: 26, bottom: 62 };
    for (const n of document.querySelectorAll('[data-over]')) {
      const b = n.getBoundingClientRect();
      if (!b.width || b.bottom <= box.top || b.top >= box.bottom) continue;
      const side = n.getAttribute('data-over');
      if (side === 'top') inset.top = Math.max(inset.top, b.bottom - box.top + 14);
      if (side === 'bottom') inset.bottom = Math.max(inset.bottom, box.bottom - b.top + 58);
      if (side === 'left' && b.width < box.width * 0.62) inset.left = Math.max(inset.left, b.right - box.left + (set.scene && set.scene.kind === 'skills' ? 64 : 36));
      if (side === 'left' && b.width >= box.width * 0.62) inset.bottom = Math.max(inset.bottom, box.bottom - b.top + 60);
    }
    set.stage.setInsets(inset);
    if (set.w !== box.width || set.h !== box.height) { set.w = box.width; set.h = box.height; set.stage.size(box.width, box.height); if (set.shown && set.tall !== set.isTall()) { set.shown = null; set.draw(); } }
  },
};
set.view.append(set.tags);
set.el.append(set.view); // the device list joins only when there are devices to choose
const tone = (st) => (st.stopped || st.app === 'closed' ? ' bad' : st.reached || st.read || st.proven ? ' ok' : '');
const local = (e) => { const b = set.view.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top]; };
set.view.addEventListener('pointermove', (e) => {
  if (!set.stage || e.pointerType === 'touch') return;
  const p = local(e);
  set.stage.pointer(...p);
  if (!set.scene.onpick) return;
  const id = set.stage.pick(...p);
  set.stage.hover(id);
  if (set.view.hasAttribute('data-cursor') !== Boolean(id)) { set.view.toggleAttribute('data-cursor', Boolean(id)); if (id) set.view.setAttribute('data-cursor', 'device'); if (cursor) cursor.refresh(); }
});
set.view.addEventListener('pointerleave', () => { if (set.stage) { set.stage.pointer(null); set.stage.hover(null); } });
if (globalThis.ResizeObserver) new ResizeObserver(() => set.measure()).observe(set.view);

// ---------- progress ----------
const STEPS = [['baseline', 'Baseline'], ['practice', 'Practice'], ['transfer', 'Transfer'], ['review', 'Review']];
function renderStepper() {
  $stepper.replaceChildren();
  const s = state.session;
  if (!s) return;
  const idx = STEPS.findIndex(([id]) => id === s.phase);
  $stepper.append(el('ol', {}, STEPS.map(([id, label], i) => el('li', { class: `${i < idx ? 'done' : ''}${id === 'practice' ? ' warm' : ''}`, 'aria-current': i === idx ? 'step' : null }, label, i < idx ? el('span', { class: 'visually-hidden' }, ' (done)') : null))));
}

// ---------- the guided tour ----------
// A demo session with one line of guidance and a way to skip. Everything else is the real lab.
const partsFilled = () => [state.cited.size, state.answer.diagnosisId, state.answer.changeIds.size, state.answer.predictionId].filter(Boolean).length;
function renderTour() {
  const s = state.session;
  const on = Boolean(s && s.demo);
  $tour.hidden = !on;
  root.classList.toggle('touring', on);
  if (!on) return;
  const where = state.showSwitch ? 'switch' : s.phase;
  const skipped = where === 'review' && Boolean(state.report) && state.report.attempts.some(isBlank);
  const t = tourStep({ view: where, skipped, submitted: s.submitted, receipts: s.receipts ? s.receipts.length : 0, hints: s.hints ? s.hints.length : 0, cited: state.cited.size, filled: partsFilled() });
  const skip = { baseline: 'to practice', practice: 'to the switch', transfer: 'to the map' }[where];
  const button = where === 'review'
    ? el('button', { class: 'btn small', type: 'button', 'data-f': 'tour', onclick: () => practiseAgain(s.family) }, 'Try it for real')
    : skip && !s.submitted ? el('button', { class: `btn small${t.ready ? '' : ' ghost'}`, type: 'button', 'data-f': 'tour', onclick: skipAhead }, 'Skip ', el('span', { class: 'more' }, skip)) : null;
  fill($tour, el('p', { 'aria-live': 'polite' }, el('b', {}, `Tour ${t.step} of ${t.of}`), ' ', t.text), button);
}

// ---------- views ----------
let view = { key: null, update: null };
function render() {
  renderStepper();
  renderTour();
  const s = state.session;
  const key = !s ? 'landing' : state.showSwitch ? 'switch' : s.phase === 'review' ? 'review' : `lab:${s.scenario.id}`;
  root.setAttribute('data-view', key.split(':')[0]);
  root.setAttribute('data-phase', s ? s.phase : '');
  if (key !== view.key) {
    const make = { landing, switch: independenceSwitch, review: reviewView }[key] || labView;
    view = { key, ...make() };
    $main.replaceChildren(view.el);
    root.scrollTop = 0;
  }
  if (view.update) view.update();
  if (cursor) { cursor.setWarm(s && s.phase === 'practice' && !s.submitted); cursor.refresh(); }
}

function focusMain() {
  const h = $main.querySelector('h1');
  if (h) { h.setAttribute('tabindex', '-1'); h.focus({ preventScroll: true }); }
}

// ----- landing -----
let preview = null;
function landing() {
  const families = state.config ? state.config.families : [{ id: 'dns', title: 'Name resolution (DNS)' }, { id: 'gateway', title: 'Default gateway and routing' }, { id: 'service', title: 'Service availability' }];
  const coachLine = el('p', { class: 'small' });
  let family = 'gateway';
  let lampOn = true;
  let touched = false;
  let turn = 0;
  let proven = [];
  const caption = el('p', { class: 'caption' });
  const lamp = el('button', { class: 'lamp', type: 'button', role: 'switch', 'aria-checked': 'true', 'data-light': 'coach', onclick: () => { touched = true; flip(!lampOn); } }, el('span', { class: 'lamp-track', 'aria-hidden': 'true' }), el('span', {}, 'Coach light'));
  const hero = el('section', { class: 'hero lamp-on', 'aria-labelledby': 'hero-h' });

  const showSet = () => { if (preview) set.use({ kind: 'network', id: `preview-${family}`, scenario: preview[family], lit: litState(preview[family], proven), coach: lampOn, labels: 'tags' }); };
  const alive = (t) => t === turn && view.key === 'landing';

  // Off: the stage replays two checks recorded from the real simulator.
  async function flip(on) {
    const t = (turn += 1);
    lampOn = on;
    proven = [];
    hero.classList.toggle('lamp-on', on);
    lamp.setAttribute('aria-checked', String(on));
    lamp.setAttribute('data-light', on ? 'coach' : 'own');
    if (cursor) cursor.refresh();
    caption.textContent = on ? 'Coach on. The whole stage is lit for you.' : 'Coach off. Only what you check yourself lights up.';
    if (!preview) return;
    showSet();
    if (set.stage) set.stage.setCoach(on, on ? 700 : 1100);
    if (on) return;
    await new Promise((r) => setTimeout(r, reducedMotion() ? 0 : 1500));
    for (const r of preview[family].receipts) {
      if (!alive(t)) return;
      proven = [...proven, r];
      const lit = litState(preview[family], proven);
      if (set.stage) set.expect(lit);
      showSet();
      if (set.stage) set.stage.play(r, lit);
      caption.textContent = r.observation;
      await new Promise((res) => setTimeout(res, reducedMotion() ? 0 : 2600));
    }
  }

  const start = (demo) => run(async () => {
    const data = await api('POST', '/api/session', { family, demo });
    turn += 1;
    state.showSwitch = false;
    adopt(data.session);
    render();
    focusMain();
    say(demo ? 'Tour started.' : 'Baseline started. You are on your own for this one.', { quiet: demo });
  }, 'Starting the lab…');

  hero.append(
    el('div', { class: 'hero-text', 'data-over': 'left' },
      el('h1', { id: 'hero-h' }, el('span', { class: 'with' }, 'Learn with a coach.'), ' ', el('span', { class: 'without' }, 'Prove it without one.')),
      el('p', { class: 'lede' }, 'Fix a broken campus network three times: alone, with a coach, then alone again on a network you have never seen. The last score is yours.'),
      el('form', { class: 'card', onsubmit: (e) => { e.preventDefault(); start(false); } },
        el('div', { class: 'row' },
          el('button', { class: 'btn primary', type: 'submit', 'data-magnet': true }, 'Try the lab'),
          el('button', { class: 'btn link tour-link', type: 'button', onclick: () => start(true) }, 'Take the two-minute tour')),
        el('p', { class: 'small' }, 'No sign-up. Nothing is timed.'),
        el('fieldset', { class: 'families' },
          el('legend', {}, 'Kind of fault'),
          families.map((f) => el('label', { class: 'choice' },
            el('input', { type: 'radio', name: 'family', value: f.id, checked: f.id === family, onchange: () => { family = f.id; touched = true; if (preview) flip(lampOn); } }),
            el('span', {}, f.title)))),
      )),
    el('div', { class: 'hero-lamp', 'data-over': 'bottom' }, lamp, caption),
  );
  hero.prepend(set.el);

  const page = el('div', { class: 'landing' }, hero, whySection(), actsSection(), truthSection(coachLine));
  const begin = () => {
    if (view.key !== 'landing' || !preview) return;
    showSet();
    caption.textContent = 'Coach on. The whole stage is lit for you.';
    drawActs(page);
    if (!reducedMotion()) setTimeout(() => { if (!touched && view.key === 'landing' && !document.hidden) flip(false); }, 3400);
  };
  if (preview) setTimeout(begin, 0);
  else fetch('/preview.json').then((r) => r.json()).then((p) => { preview = p; begin(); }).catch(() => {});
  return {
    el: page,
    update() {
      coachLine.textContent = state.config && state.config.coach === 'ai' ? 'On this server the practice coach is an AI model. Every reply is checked by the server, with built-in hints as a fallback.' : 'On this server the practice coach uses built-in hints. No AI provider is configured.';
    },
  };
}

// An outside study, plotted on its own terms: difference from students who
// never had the AI. The words beside it say what it does not show.
function whySection() {
  const bar = (value, light, label) => {
    const b = el('span', { class: `bar ${light} ${value < 0 ? 'neg' : 'pos'}` });
    b.style.width = `${Math.abs(value)}%`;
    return el('li', {}, el('span', { class: 'bar-label' }, label), el('span', { class: 'bar-plot' }, b, el('b', { class: value < 0 ? 'neg' : 'pos' }, value > 0 ? `+${value}%` : `−${Math.abs(value)}%`)));
  };
  const chart = el('figure', { class: 'study' },
    el('figcaption', {}, 'Grades compared with students who never had the AI'),
    el('ul', {}, bar(48, 'tungsten', 'Practice, with unrestricted GPT-4'), bar(-17, 'daylight', 'Afterwards, with it taken away')),
    el('p', { class: 'small' }, 'Bastani et al., “Generative AI without guardrails can harm learning”, PNAS 2025, doi:10.1073/pnas.2422633122. Nearly 1,000 high-school maths students.'));
  const n = chart.querySelectorAll('.bar-plot b');
  n[0].style.left = 'calc(25% + 48% + .6rem)';
  n[1].style.left = 'calc(25% + .6rem)';
  return el('section', { class: 'sheet why-sheet', 'data-surface': 'paper', 'aria-labelledby': 'why-h' },
    el('div', {},
      el('h2', { id: 'why-h' }, 'Help can hide what you have not learned yet'),
      el('p', {}, 'With an AI beside you, practice goes well. The question is what is left when it leaves.'),
      el('p', {}, 'OFFSCRIPT asks that every time. It switches its own coach off, hands you a network you have not seen, and scores that separately.'),
      el('p', { class: 'small' }, 'This study is about a different tool. OFFSCRIPT has not been tested with students yet.')),
    chart);
}

function actsSection() {
  const act = (n, light, name, text) => el('li', { class: light }, el('div', { class: 'act-plan', 'data-act': n }), el('h3', {}, name), el('p', {}, text));
  return el('section', { class: 'acts', 'aria-labelledby': 'acts-h' },
    el('h2', { id: 'acts-h' }, 'Three networks, one skill'),
    el('ol', {},
      act(0, 'own', 'Baseline, alone', 'Run checks, cite what they prove, name the fault, fix it. This shows where you start.'),
      act(1, 'coached', 'Practice, with the coach', 'The coach asks questions and points its lamp at what to check next. It never gives the answer.'),
      act(2, 'own', 'Transfer, alone', 'The coach goes dark. A new network, the same kind of fault. This is the score that counts.')),
    el('p', { class: 'acts-end' }, 'Then an evidence map puts the three scores side by side and shows which skills you showed on your own.'));
}
function drawActs(page) {
  if (!preview) return;
  const none = (sc) => litState(sc, []);
  const pics = [
    plan(preview.dns, litState(preview.dns, preview.dns.receipts.slice(0, 1)), { mini: true }),
    plan(preview.dns, none(preview.dns), { mini: true, coach: true }),
    plan(preview.gateway, litState(preview.gateway, preview.gateway.receipts.slice(0, 1)), { mini: true }),
  ];
  page.querySelectorAll('[data-act]').forEach((n, i) => n.replaceChildren(pics[i]));
}

function truthSection(coachLine) {
  const row = (t, d) => el('div', {}, el('dt', {}, t), el('dd', {}, d));
  return el('section', { class: 'sheet truth', 'data-surface': 'paper', 'aria-labelledby': 'truth-h' },
    el('div', {}, el('h2', { id: 'truth-h' }, 'How the score is made'), coachLine),
    el('dl', {},
      row('The network answers, not an AI', 'Every ping, lookup and page load is computed from a model of the network. Change the model and the evidence changes.'),
      row('Your fix is actually tried', 'The server applies your change to a copy of the network and checks whether the app opens.'),
      row('The coach does not have the answer', 'It is never sent the answer key, its replies are screened before you see them, and the server refuses hints outside practice.'),
      row('The AI never grades', 'Scores come from code, and every point comes with a reason.')));
}

// ----- lab -----
const PHASE_NAME = { baseline: 'Baseline', practice: 'Practice', transfer: 'Transfer' };

function labView() {
  const sc = state.session.scenario;
  const s0 = state.session;
  const again = s0.phase === 'practice' && s0.history.filter((h) => h.phase === 'practice').length > (s0.submitted ? 1 : 0);
  const tag = el('div', { class: 'phase-tag' });
  const consoleBar = el('div', { class: 'console', 'data-over': 'bottom' });
  const coach = el('div', { class: 'coach-slot' });
  const book = el('div', { class: 'book-body' });
  const floor = el('section', { class: 'floor', 'aria-labelledby': 'lab-h' },
    el('header', { class: 'brief', 'data-over': 'top' },
      el('div', { class: 'brief-line' }, tag, el('p', { class: 'meta' }, `${PHASE_NAME[s0.phase]}${again ? ' · retry on a new variant' : ''} · ${sc.familyTitle}${s0.demo ? ' · demo scenario' : ''}`)),
      el('h1', { id: 'lab-h' }, sc.title),
      el('ul', { class: 'symptoms' }, sc.symptoms.map((t) => el('li', {}, t))),
      el('p', { class: 'goal' }, 'Goal: the student laptop opens ', el('code', {}, `https://${sc.app.name}`), ' by name.')),
    set.el,
    consoleBar);
  const page = el('div', { class: 'lab' }, floor, el('section', { class: 'book', 'data-surface': 'paper', 'aria-label': 'Coach and answer' }, coach, book));

  return {
    el: page,
    update() {
      const s = state.session;
      const on = s.phase === 'practice' && !s.submitted;
      fill(tag, s.phase === 'practice' ? el('span', { class: `tag ${on ? 'coach-on' : 'alone'}` }, on ? 'Coach on' : 'Answer submitted') : el('span', { class: 'tag alone' }, 'Coach off'), el('span', { class: 'visually-hidden' }, s.phase === 'practice' ? '' : ', on your own'));
      fill(consoleBar, consoleView(s));
      fill(coach, on ? coachPanel() : null);
      fill(book, s.submitted ? resultPanel() : answerPanel(s.scenario));
      labScene();
    },
  };
}

function labLight(s) {
  const lit = litState(s.scenario, s.receipts);
  return s.submitted ? afterSubmit(s.scenario, lit, s.result.fixedInSimulator) : lit;
}

function labScene() {
  const s = state.session;
  set.use({
    kind: 'network', id: s.scenario.id, scenario: s.scenario, lit: labLight(s), coach: s.phase === 'practice', labels: 'buttons',
    select: state.selectedNode, onpick: selectNode, point: pointed(s),
  });
}

// The device named by the newest hint, until that check has been run.
function pointed(s) {
  const h = s.hints[s.hints.length - 1];
  if (!h || !h.nextProbeId || s.submitted) return null;
  const [nodeId, probe] = h.nextProbeId.split(':');
  return s.receipts.some((r) => r.nodeId === nodeId && r.probe === probe) ? null : nodeId;
}

function selectNode(id) {
  state.selectedNode = id;
  render();
  const btn = [...set.list.querySelectorAll('button')].find((b) => b.getAttribute('data-id') === id);
  if (btn) btn.focus({ preventScroll: true });
}

function consoleView(s) {
  const last = s.receipts[s.receipts.length - 1];
  const caption = el('p', { class: `caption ${last ? outcomeOf(last) : ''}` }, last ? last.observation : s.phase === 'practice' ? 'Nothing checked yet. The coach’s lamp shows where things are, not whether they work.' : 'Nothing checked yet. Unlit devices are unproven.');
  if (s.submitted) return [caption];
  const node = s.scenario.nodes.find((n) => n.id === state.selectedNode);
  const suggested = pointed(s) && s.hints[s.hints.length - 1].nextProbeId;
  return [caption, node
    ? el('div', { class: 'probe-bar', role: 'group', 'aria-label': `Checks on ${node.label}` },
      el('p', {}, el('strong', {}, node.label), el('span', {}, `${node.role} · `, el('span', { class: 'ip' }, node.addresses.join(', ')))),
      el('div', { class: 'row' }, node.probes.map((p) => el('button', { class: `btn ghost small${suggested === `${node.id}:${p.id}` ? ' pointed' : ''}`, type: 'button', 'data-f': `probe-${p.id}`, onclick: () => probe(node, p) }, p.label))))
    : el('p', { class: 'probe-bar' }, 'Choose a device to see the checks you can run on it.')];
}

function probe(node, p) {
  const s = state.session;
  run(async () => {
    const data = await api('POST', '/api/action', { scenarioId: s.scenario.id, revision: s.revision, requestId: rid(), action: { type: 'probe', nodeId: node.id, probe: p.id } });
    adopt(data.session);
    const lit = labLight(data.session);
    if (set.stage) set.expect(lit);
    render();
    if (set.stage) set.stage.play(data.receipt, lit);
    say(`${p.label} on ${node.label}: ${data.receipt.observation}`, { quiet: true });
  });
}

const WORD = { read: 'Read', worked: 'Worked', failed: 'Failed' };
function transcript() {
  const s = state.session;
  if (!s.receipts.length) return el('p', { class: 'empty' }, 'No checks yet. Pick a device, then a check. Each result is written down here.');
  const max = s.scenario.maxEvidence;
  const cited = s.submitted ? new Set() : state.cited;
  return el('ol', { class: 'transcript', 'data-scroll': true, 'aria-label': 'Observations, newest first' }, [...s.receipts].reverse().map((r) => {
    const kind = outcomeOf(r);
    const box = s.submitted ? null : el('label', { class: 'cite' },
      el('input', {
        type: 'checkbox', 'data-f': `cite-${r.id}`, checked: cited.has(r.id), disabled: !cited.has(r.id) && cited.size >= max,
        'aria-label': `Cite observation ${r.id.slice(1)}`,
        onchange: (e) => { if (e.target.checked) state.cited.add(r.id); else state.cited.delete(r.id); state.confirming = false; render(); },
      }), 'Cite');
    return el('li', { class: `receipt ${kind}${cited.has(r.id) ? ' cited' : ''}` },
      el('div', { class: 'rid' }, el('span', { class: 'word' }, WORD[kind]), box),
      el('p', { class: 'obs' }, r.observation));
  }));
}

// --- coach ---
function coachPanel() {
  const s = state.session;
  const ask = () => run(async () => {
    const data = await api('POST', '/api/hint', { scenarioId: s.scenario.id, revision: s.revision, requestId: rid(), question: state.question, preference: state.style });
    state.question = '';
    adopt(data.session);
    render();
    say(`New hint from the ${data.hint.source}.`, { quiet: true });
  }, 'Asking the coach…');
  const hints = [...s.hints].reverse();
  return el('section', { class: 'coach', 'data-light': 'coach', 'aria-labelledby': 'coach-h' },
    el('h2', { id: 'coach-h' }, 'Coach'),
    hints.length
      ? el('ol', { class: 'hints', reversed: true }, hints.map((h, i) => el('li', { class: `hint${i ? ' old' : ''}` },
        el('p', { class: 'src' }, `${h.source} · hint ${h.tier} of 3`),
        el('p', {}, h.hint),
        el('p', { class: 'ask-back' }, h.question),
        h.nextProbeId ? el('p', { class: 'small' }, `The lamp points at ${describeProbe(h.nextProbeId)}`) : null)))
      : el('p', {}, 'I ask questions and point at evidence. I do not know the answer, so I cannot give it away.'),
    s.hintsLeft > 0
      ? el('form', { onsubmit: (e) => { e.preventDefault(); ask(); } },
        el('label', { for: 'q' }, 'Your question (optional)'),
        (() => { const t = el('textarea', { id: 'q', rows: 1, maxlength: 280, 'data-f': 'q', oninput: (e) => { state.question = e.target.value; } }); t.value = state.question; return t; })(),
        el('div', { class: 'row' },
          el('label', { for: 'pref' }, 'Style'),
          el('select', { id: 'pref', 'data-f': 'pref', onchange: (e) => { state.style = e.target.value; } }, el('option', { value: 'brief', selected: state.style === 'brief' }, 'Brief'), el('option', { value: 'step-by-step', selected: state.style !== 'brief' }, 'Step by step')),
          el('button', { class: 'btn amber', type: 'submit', 'data-f': 'ask' }, `Ask for a hint (${s.hintsLeft} left)`)))
      : el('p', {}, 'No hints left for this scenario.'));
}

function describeProbe(id) {
  const [nodeId, probeId] = id.split(':');
  const node = state.session.scenario.nodes.find((n) => n.id === nodeId);
  const p = node && node.probes.find((x) => x.id === probeId);
  return node && p ? `${node.label}. Suggested check: ${p.label.toLowerCase()}.` : id;
}

// --- answer ---
const TABS = [['evidence', 'Evidence', 30], ['diagnosis', 'Diagnosis', 30], ['fix', 'Fix', 25], ['prediction', 'Prediction', 15]];

function answerPanel(sc) {
  const a = state.answer;
  const s = state.session;
  const done = { evidence: state.cited.size > 0, diagnosis: Boolean(a.diagnosisId), fix: a.changeIds.size > 0, prediction: Boolean(a.predictionId) };
  const filled = Object.values(done).filter(Boolean).length;
  const changed = () => { state.confirming = false; render(); };
  const showPreview = (c) => run(async () => {
    const data = await api('POST', '/api/action', { scenarioId: sc.id, revision: s.revision, requestId: rid(), action: { type: 'preview', changeId: c.id } });
    state.previews[c.id] = data.preview;
    render();
    say(`Preview shown for: ${c.label}. A preview does not tell you whether the change works.`, { quiet: true });
  });
  const tab = (id, focus) => { state.tab = id; render(); if (focus) document.getElementById(`tab-${id}`).focus(); };
  const onkey = (e) => {
    const i = TABS.findIndex(([id]) => id === state.tab);
    const to = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: TABS.length - 1 }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    tab(TABS[(to + TABS.length) % TABS.length][0], true);
  };
  const panel = (id, ...kids) => el('div', { class: 'panel', role: 'tabpanel', id: `panel-${id}`, 'aria-labelledby': `tab-${id}`, hidden: state.tab !== id }, kids);
  const next = s.phase === 'baseline' && !s.demo ? nextStep({ receipts: s.receipts.length, cited: state.cited.size, answer: { diagnosisId: a.diagnosisId, changes: a.changeIds.size, predictionId: a.predictionId } }) : null;

  return el('form', { class: 'answer', 'aria-labelledby': 'ans-h', onsubmit: (e) => { e.preventDefault(); onSubmit(); } },
    el('div', { class: 'answer-head' }, el('h2', { id: 'ans-h' }, 'Your answer'), next ? el('p', { class: 'next' }, next) : null),
    el('div', { class: 'tabs', role: 'tablist', 'aria-label': 'Parts of your answer', onkeydown: onkey }, TABS.map(([id, label, max]) => el('button', {
      type: 'button', role: 'tab', id: `tab-${id}`, 'data-f': `tab-${id}`, class: done[id] ? 'done' : '', 'aria-controls': `panel-${id}`, 'aria-selected': String(state.tab === id), tabindex: state.tab === id ? '0' : '-1', onclick: () => tab(id),
    }, label, el('span', {}, done[id] ? 'Filled in' : `${max} points`)))),
    el('div', { class: 'panels' },
      panel('evidence',
        el('p', { class: 'counter' }, `${state.cited.size} of ${sc.maxEvidence} observations cited.`),
        el('p', { class: 'small' }, 'Full marks need evidence for three things: what works, what fails, and why.'),
        transcript()),
      panel('diagnosis', el('fieldset', { class: 'group' },
        el('legend', {}, 'What is wrong?'),
        sc.diagnosisOptions.map((d) => el('label', { class: 'choice' },
          el('input', { type: 'radio', name: 'diag', value: d.id, 'data-f': `diag-${d.id}`, checked: a.diagnosisId === d.id, onchange: () => { a.diagnosisId = d.id; changed(); } }),
          el('span', {}, d.label))))),
      panel('fix', el('fieldset', { class: 'group' },
        el('legend', {}, `What would you change? Choose up to ${sc.maxChanges}.`),
        sc.changeOptions.map((c) => el('div', { class: 'fix' },
          el('label', { class: 'choice' },
            el('input', {
              type: 'checkbox', value: c.id, 'data-f': `fix-${c.id}`, checked: a.changeIds.has(c.id), disabled: !a.changeIds.has(c.id) && a.changeIds.size >= sc.maxChanges,
              onchange: (e) => { if (e.target.checked) a.changeIds.add(c.id); else a.changeIds.delete(c.id); changed(); },
            }),
            el('span', {}, c.label)),
          state.previews[c.id] ? previewBox(state.previews[c.id]) : el('button', { class: 'btn link small', type: 'button', 'data-f': `prev-${c.id}`, onclick: () => showPreview(c), 'aria-label': `Preview the settings this changes: ${c.label}` }, 'Preview settings'))))),
      panel('prediction', el('fieldset', { class: 'group' },
        el('legend', {}, 'After your fix, what will you see?'),
        sc.predictionOptions.map((p) => el('label', { class: 'choice' },
          el('input', { type: 'radio', name: 'pred', value: p.id, 'data-f': `pred-${p.id}`, checked: a.predictionId === p.id, onchange: () => { a.predictionId = p.id; changed(); } }),
          el('span', {}, p.label)))))),
    el('div', { class: 'answer-foot' }, state.confirming
      ? el('div', { class: 'notice', role: 'alert' },
        el('p', {}, filled === 4 ? 'Submit now? You cannot change the answer afterwards.' : `Submit now? ${filled} of 4 parts are filled in. Empty parts show as “not attempted”. You cannot change the answer afterwards.`),
        el('div', { class: 'row' },
          el('button', { class: 'btn teal', type: 'button', 'data-f': 'confirm', onclick: () => doSubmit() }, 'Confirm and submit'),
          el('button', { class: 'btn ghost', type: 'button', onclick: () => { state.confirming = false; render(); } }, 'Keep working')))
      : el('div', { class: 'row' },
        el('button', { class: 'btn primary', type: 'submit', 'data-f': 'submit', 'data-magnet': true }, 'Submit answer'),
        el('span', { class: 'small' }, `${filled} of 4 filled in`))));
}

function previewBox(p) {
  return el('div', { class: 'preview' },
    el('p', {}, p.note),
    p.lines.map((l) => el('dl', {}, el('dt', {}, `${l.node}, ${l.field}`), el('dd', { class: 'was' }, l.before), el('dd', { class: 'now' }, l.after))));
}

function onSubmit() {
  state.confirming = true;
  render();
  const btn = document.querySelector('.notice .btn.teal');
  if (btn) btn.focus();
}

const sendAnswer = (answer) => {
  const s = state.session;
  return api('POST', '/api/submit', { scenarioId: s.scenario.id, revision: s.revision, requestId: rid(), answer });
};

function doSubmit() {
  const a = state.answer;
  run(async () => {
    const data = await sendAnswer({ diagnosisId: a.diagnosisId, evidence: [...state.cited], changeIds: [...a.changeIds], predictionId: a.predictionId });
    adopt(data.session);
    const lit = labLight(data.session);
    if (set.stage) set.expect(lit);
    render();
    if (set.stage) set.stage.outcome(lit);
    const h = document.getElementById('res-h');
    if (h) { h.focus({ preventScroll: true }); h.scrollIntoView({ block: 'start' }); }
    say(`Submitted. Score: ${data.result.total} out of 100.`, { quiet: true });
  }, 'Trying your fix on a copy of the network…');
}

const NEXT = { baseline: ['practice', 'Continue to practice'], practice: ['transfer', 'Switch the coach off'], transfer: ['review', 'See my evidence map'] };
async function advance(to) {
  const data = await api('POST', '/api/advance', { revision: state.session.revision, requestId: rid(), to });
  adopt(data.session);
  render();
  focusMain();
}

// Demo sessions only: hand this scenario in blank and move on. It is a normal
// submission, so the report shows these parts as not attempted.
function skipAhead() {
  run(async () => {
    const to = NEXT[state.session.phase][0];
    const data = await sendAnswer({ diagnosisId: null, evidence: [], changeIds: [], predictionId: null });
    adopt(data.session);
    await advance(to);
  }, 'Skipping ahead. This scenario is handed in blank.');
}

// --- result ---
function resultPanel() {
  const s = state.session;
  const r = s.result;
  const next = NEXT[s.phase];
  const go = (to) => run(() => advance(to));
  return [el('section', { class: 'result', 'aria-labelledby': 'res-h' },
    el('h2', { id: 'res-h', tabindex: '-1' }, 'Result'),
    el('div', { class: 'score' }, el('span', { class: 'big' }, String(r.total)), el('span', {}, 'out of 100')),
    el('p', { class: `verdict ${r.fixedInSimulator ? 'good' : 'bad'}` }, r.fixedInSimulator ? 'In the simulator, your fix makes the app open by name.' : r.parts.correction == null ? 'No fix was tried, so the app still does not open by name.' : 'In the simulator, the app still does not open by name with your fix.'),
    slotHead(),
    slots(r.parts, s.phase === 'practice' ? 'warm' : 'own'),
    resultTable(r),
    el('div', { class: 'row' },
      el('button', { class: `btn primary ${s.phase === 'practice' ? 'teal' : ''}`, type: 'button', 'data-magnet': true, onclick: () => go(next[0]) }, next[1]),
      s.phase === 'practice' && s.retriesLeft > 0 ? el('button', { class: 'btn ghost', type: 'button', onclick: () => go('retry') }, `Practise on a new variant (${s.retriesLeft} left)`) : null)),
  s.receipts.length ? el('details', { class: 'ran' }, el('summary', {}, `Checks you ran (${s.receipts.length})`), transcript()) : null];
}

// ----- the independence switch -----
function independenceSwitch() {
  const s = state.session;
  const page = el('section', { class: 'switch', 'aria-labelledby': 'sw-h' },
    set.el,
    el('div', { class: 'switch-text', 'data-over': 'left' },
      el('div', { class: 'toggle', 'aria-hidden': 'true' }, el('span', {}, 'Coach'), el('span', { class: 'lamp-track' }), el('span', { class: 'sw-label' }, 'on')),
      el('h1', { id: 'sw-h' }, 'Your turn — new scenario, same underlying skill'),
      el('p', {}, 'The coach is off. New devices, new addresses, nothing you have been shown before. This is the score that counts.'),
      el('button', { class: 'btn primary teal', type: 'button', 'data-magnet': true, onclick: () => { state.showSwitch = false; render(); focusMain(); say('Transfer started. Coach off.'); } }, 'Start transfer')));
  setTimeout(() => {
    page.classList.add('off');
    page.querySelector('.sw-label').textContent = 'off';
  }, reducedMotion() ? 0 : 900);
  return {
    el: page,
    update: () => set.use({ kind: 'network', id: s.scenario.id, scenario: s.scenario, lit: litState(s.scenario, []), coach: false, lampOff: true, labels: 'tags' }),
  };
}

// ----- review -----
function reviewView() {
  const page = el('div', { class: 'review' }, el('h1', { class: 'loading' }, 'Evidence map'), el('p', {}, 'Loading your report…'));
  api('GET', '/api/report').then((data) => {
    state.report = data.report;
    if (view.el !== page) return;
    page.replaceChildren(...reviewContent(data.report));
    set.use({ kind: 'skills', id: `skills-${data.report.attempts.length}`, report: data.report });
    renderTour(); // the closing line depends on what was really attempted
    focusMain();
    if (cursor) cursor.refresh();
  }).catch((e) => say(e.message, { error: true }));
  return { el: page };
}

// Handed in with nothing filled in: shown as such, and never compared.
const isBlank = (attempt) => PARTS.every(([k]) => attempt.parts[k] == null);
function reviewContent(rep) {
  const m = rep.metrics;
  const last = (phase) => [...rep.attempts].reverse().find((a) => a.phase === phase);
  const download = () => {
    const blob = new Blob([JSON.stringify(rep, null, 2)], { type: 'application/json' });
    const a = el('a', { href: URL.createObjectURL(blob), download: 'offscript-report.json' });
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };
  const startOver = () => run(async () => {
    await api('DELETE', '/api/session');
    state.session = null;
    state.report = null;
    render();
    focusMain();
    say('Session deleted.');
  });
  const blank = (phase) => { const a = last(phase); return Boolean(a) && isBlank(a); };
  const line = (name, who, light, total, phase) => {
    const a = last(phase);
    return el('div', { class: `metric ${light}` },
      el('div', { class: 'k' }, el('b', {}, name), blank(phase) ? 'handed in blank' : who),
      slots(a && a.parts, light),
      el('div', { class: 'v' }, blank(phase) ? '–' : total ?? '–'));
  };
  // A difference from an attempt nobody made would look like a result, so it is not shown.
  const gap = (n, sum, text, ...phases) => {
    const none = phases.find(blank);
    return el('div', { class: 'metric gap' }, el('div', { class: 'v' }, none ? '–' : signed(n)), el('div', { class: 'k' }, `${sum}: ${none ? `nothing to compare, ${none} was handed in blank` : text}`));
  };
  const shown = Object.values(rep.skillsTransfer).filter((v) => SKILL_STATE[v] === 'shown').length;
  const tested = Object.values(rep.skillsTransfer).filter((v) => SKILL_STATE[v] !== 'none').length;
  return [
    el('section', { class: 'map', 'aria-labelledby': 'map-h' },
      set.el,
      el('div', { class: 'map-scores', 'data-over': 'left' },
        el('h1', { id: 'map-h' }, 'Evidence map'),
        el('p', { class: 'lede' }, `${rep.demo ? 'Demo session. ' : ''}What you showed on your own, and what the coach helped with.`),
        el('div', { class: 'metrics' },
          el('div', { class: 'metric-head' }, el('span', {}), slotHead(), el('span', {}, '/100')),
          line('Baseline', 'alone', 'own', m.B, 'baseline'),
          line('Practice', 'with the coach', 'warm', m.P, 'practice'),
          line('Transfer', 'alone, new network', 'own', m.T, 'transfer'),
          el('div', { class: 'gaps' }, gap(m.transferMinusBaseline, 'T − B', 'change on your own', 'baseline', 'transfer'), gap(m.practiceMinusTransfer, 'P − T', 'drop without the coach', 'practice', 'transfer'))),
        el('p', { class: 'small' }, m.note)),
      el('p', { class: 'map-caption', 'data-over': 'bottom' }, tested ? [`${shown} of ${tested} skills tested in transfer were shown alone. `, el('span', { class: 'of-picture' }, 'Each step rests on the ones before it.')] : 'No skills were tested in transfer.')),
    el('div', { class: 'sheet after', 'data-surface': 'paper' },
      rep.revisit
        ? el('section', { class: 'revisit', 'aria-labelledby': 'rv-h' },
          el('h2', { id: 'rv-h' }, `Revisit first: ${rep.revisit.label}`),
          el('p', {}, rep.revisit.unlocks.length ? `It comes before: ${rep.revisit.unlocks.join(', ')}. Strengthen this one and the rest gets easier.` : 'This is the skill to work on next.'),
          el('button', { class: 'btn primary', type: 'button', 'data-magnet': true, onclick: () => practiseAgain(rep.family) }, 'Practise this fault family again'))
        : (m.T != null ? el('section', { class: 'revisit' }, el('h2', {}, tested ? 'Nothing to revisit here' : 'Nothing was tested'), el('p', {}, tested ? 'Every skill tested in the transfer scenario was shown on your own. Try another fault family next.' : 'Transfer was handed in blank. Start again to see what you can do on your own.')) : null),
      el('section', {}, el('h2', {}, 'Skills, before and after'), skillTable(rep)),
      el('section', {}, el('h2', {}, 'Every attempt'),
        el('div', {}, rep.attempts.map((a) => el('details', { class: 'attempt' },
          el('summary', {}, el('b', {}, `${a.label[0].toUpperCase()}${a.label.slice(1)}`), el('span', {}, a.title), el('span', { class: 'num' }, isBlank(a) ? 'handed in blank' : `${a.total}/100`), el('span', { class: 'small' }, `${a.checksRun} check${a.checksRun === 1 ? '' : 's'}, ${a.coachHintsUsed} hint${a.coachHintsUsed === 1 ? '' : 's'}`)),
          resultTable({ parts: a.parts, reasons: a.reasons }))))),
      el('div', { class: 'row end' },
        el('button', { class: 'btn', type: 'button', onclick: download }, 'Download report (JSON)'),
        el('button', { class: 'btn ghost', type: 'button', onclick: () => window.print() }, 'Print'),
        el('button', { class: 'btn danger', type: 'button', onclick: startOver }, 'Delete my session and start again'))),
  ];
}

function practiseAgain(family) {
  run(async () => {
    const data = await api('POST', '/api/session', { family });
    state.showSwitch = false;
    adopt(data.session);
    render();
    focusMain();
    say('New session started. Your previous session was replaced.');
  });
}

// ---------- boot ----------
let cursor = null;
initPrefs();
api('GET', '/api/config').then((c) => { state.config = c; if (!state.session && view.update) view.update(); }).catch(() => {});
refresh();
// The lens is decoration, so it loads last and only where it can work.
if (typeof WebGL2RenderingContext !== 'undefined') {
  const late = globalThis.requestIdleCallback || ((f) => setTimeout(f, 200));
  late(async () => {
    try {
      const { createCursor } = await import('./cursor.js');
      cursor = createCursor({ allowed: () => prefs.pointer === 'lens' && prefs.contrast !== 'high' && !reducedMotion() });
      if (cursor) render();
    } catch (e) { console.warn('Lens cursor unavailable:', e.message); }
  });
}
