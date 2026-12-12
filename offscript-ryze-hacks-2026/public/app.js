// OFFSCRIPT front end. Vanilla JS, no build step. All text from the server is
// inserted with textContent, never as HTML. The browser never holds the answer
// key: it only shows observations and sends the learner's choices.
const $main = document.getElementById('main');
const $status = document.getElementById('status');
const $stepper = document.getElementById('stepper');
const SVGNS = 'http://www.w3.org/2000/svg';

const state = {
  config: null,
  session: null,
  report: null,
  selectedNode: null,
  cited: new Set(),
  answer: { diagnosisId: null, changeIds: new Set(), predictionId: null },
  previews: {},
  confirming: false,
  showSwitch: false,
  busy: false,
  scenarioId: null,
};

// ---------- helpers ----------
function el(tag, attrs = {}, ...kids) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k === 'class') n.className = v;
    else if (k === 'text') n.textContent = v;
    else if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
    else n.setAttribute(k, v === true ? '' : v);
  }
  for (const kid of kids.flat()) if (kid != null && kid !== false) n.append(kid instanceof Node ? kid : document.createTextNode(String(kid)));
  return n;
}
function svg(tag, attrs = {}, ...kids) {
  const n = document.createElementNS(SVGNS, tag);
  for (const [k, v] of Object.entries(attrs)) if (v != null) n.setAttribute(k, v);
  for (const kid of kids.flat()) if (kid != null) n.append(kid instanceof Node ? kid : document.createTextNode(String(kid)));
  return n;
}
const rid = () => (crypto.randomUUID ? crypto.randomUUID().replaceAll('-', '') : String(Date.now()) + Math.random().toString(36).slice(2));
function say(msg, isError = false) {
  $status.textContent = msg;
  $status.classList.toggle('error', isError);
}
const reducedMotion = () => document.documentElement.classList.contains('motion-reduce') || matchMedia('(prefers-reduced-motion: reduce)').matches;
const signed = (n) => (n == null ? 'not yet measured' : n > 0 ? `+${n}` : String(n));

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
  if (busyMsg) say(busyMsg);
  try {
    await fn();
  } catch (e) {
    if (e.code === 'stale_revision' || e.code === 'wrong_scenario') {
      say(`${e.message} Reloading your session.`, true);
      await refresh();
    } else if (e.status === 401) {
      state.session = null;
      say('Your session has ended. Start the lab again.', true);
      render();
    } else say(e.message, true);
  } finally {
    state.busy = false;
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

// ---------- preferences ----------
const PREF_KEY = 'offscript-prefs';
function loadPrefs() {
  let p = { text: 'standard', contrast: 'standard', motion: 'system' };
  try { p = { ...p, ...JSON.parse(localStorage.getItem(PREF_KEY) || '{}') }; } catch { /* ignore */ }
  return p;
}
function applyPrefs(p) {
  const h = document.documentElement.classList;
  h.toggle('text-large', p.text === 'large');
  h.toggle('contrast-high', p.contrast === 'high');
  h.toggle('motion-reduce', p.motion === 'reduce');
  for (const [k, v] of Object.entries(p)) {
    const input = document.querySelector(`#prefs input[name="${k}"][value="${v}"]`);
    if (input) input.checked = true;
  }
}
function initPrefs() {
  const p = loadPrefs();
  applyPrefs(p);
  const toggle = document.getElementById('prefs-toggle');
  const panel = document.getElementById('prefs');
  toggle.addEventListener('click', () => {
    panel.hidden = !panel.hidden;
    toggle.setAttribute('aria-expanded', String(!panel.hidden));
  });
  panel.addEventListener('change', (e) => {
    const next = { ...loadPrefs(), [e.target.name]: e.target.value };
    try { localStorage.setItem(PREF_KEY, JSON.stringify(next)); } catch { /* ignore */ }
    applyPrefs(next);
  });
}

// ---------- stepper ----------
const STEPS = [['baseline', 'Baseline'], ['practice', 'Practice'], ['transfer', 'Transfer'], ['review', 'Review']];
function renderStepper() {
  $stepper.replaceChildren();
  const s = state.session;
  if (!s) return;
  const idx = STEPS.findIndex(([id]) => id === s.phase);
  $stepper.append(el('ol', {}, STEPS.map(([id, label], i) => el('li', { class: i < idx ? 'done' : '', 'aria-current': i === idx ? 'step' : null }, `${i < idx ? '✓ ' : ''}${label}`))));
}

// ---------- views ----------
function render() {
  renderStepper();
  const s = state.session;
  let view;
  if (!s) view = landing();
  else if (state.showSwitch) view = independenceSwitch();
  else if (s.phase === 'review') view = reviewView();
  else view = labView();
  $main.replaceChildren(view);
}

function focusMain() {
  const h = $main.querySelector('h1');
  if (h) { h.setAttribute('tabindex', '-1'); h.focus(); }
}

function landing() {
  const families = state.config ? state.config.families : [{ id: 'dns', title: 'Name resolution (DNS)' }, { id: 'gateway', title: 'Default gateway and routing' }, { id: 'service', title: 'Service availability' }];
  const coachLine = state.config && state.config.coach === 'ai' ? 'Practice coach: AI, checked by the server, with built-in hints as a fallback.' : 'Practice coach: built-in hints (no AI provider is configured on this server).';
  let family = 'dns';
  let demo = false;
  const start = () => run(async () => {
    const data = await api('POST', '/api/session', { family, demo });
    state.showSwitch = false;
    adopt(data.session);
    say('Baseline started. You are on your own for this one.');
    render();
    focusMain();
  }, 'Starting the lab…');
  return el('div', {},
    el('section', { class: 'hero' },
      el('div', {},
        el('h1', {}, 'Learn with a coach. Prove it without one.'),
        el('p', { class: 'lede' }, 'OFFSCRIPT is a network troubleshooting lab. You investigate a broken campus network, cite the evidence, choose a fix and predict what happens. Then the coach switches off, and a new network shows whether the skill is yours.'),
        el('ol', { class: 'phases' },
          el('li', {}, el('span', { class: 'tag alone' }, 'Baseline'), el('span', {}, 'Solve one scenario on your own, so we know where you start.')),
          el('li', {}, el('span', { class: 'tag coach' }, 'Practice'), el('span', {}, 'A similar scenario with a coach that asks questions and points at evidence, but never gives the answer.')),
          el('li', {}, el('span', { class: 'tag alone' }, 'Transfer'), el('span', {}, 'A new network with the same kind of fault. No coach. This is the score that counts.')),
          el('li', {}, el('span', { class: 'tag neutral' }, 'Review'), el('span', {}, 'Your three scores side by side, and which skills you showed on your own.')),
        ),
        el('p', { class: 'small' }, coachLine),
      ),
      el('form', { class: 'card', onsubmit: (e) => { e.preventDefault(); start(); } },
        el('h2', {}, 'Start a session'),
        el('fieldset', { class: 'group' },
          el('legend', {}, 'Which kind of fault?'),
          families.map((f, i) => el('label', { class: 'choice' },
            el('input', { type: 'radio', name: 'family', value: f.id, checked: i === 0, onchange: () => { family = f.id; } }),
            el('span', {}, f.title)))),
        el('label', { class: 'choice' },
          el('input', { type: 'checkbox', onchange: (e) => { demo = e.target.checked; } }),
          el('span', {}, 'Demo mode: fixed scenarios that are the same for everyone (for judges and walkthroughs)')),
        el('div', { class: 'row' }, el('button', { class: 'btn', type: 'submit' }, 'Try the lab')),
        el('p', { class: 'small' }, 'No sign-up. Three short scenarios: on your own, with a coach, then on your own again.'),
      ),
    ),
  );
}

function phaseTag(s) {
  if (s.phase === 'practice') return el('span', { class: 'tag coach' }, '● Coach on');
  return el('span', { class: 'tag alone' }, '○ Coach off · on your own');
}

function labView() {
  const s = state.session;
  const sc = s.scenario;
  const phaseName = { baseline: 'Baseline', practice: 'Practice', transfer: 'Transfer' }[s.phase];
  const practiceRetry = s.phase === 'practice' && s.history.filter((h) => h.phase === 'practice').length > 0;
  return el('div', {},
    el('div', { class: 'lab-head' },
      el('div', {},
        el('p', { class: 'meta' }, `${phaseName}${practiceRetry ? ' · retry (a new practice variant)' : ''} · ${sc.familyTitle}${s.demo ? ' · demo scenario' : ''}`),
        el('h1', {}, sc.title),
        el('ul', { class: 'symptoms' }, sc.symptoms.map((t) => el('li', {}, t))),
        el('p', { class: 'small' }, `Goal: the student laptop opens https://${sc.app.name} by name.`),
      ),
      phaseTag(s),
    ),
    s.submitted ? resultPanel() : null,
    !s.submitted && !s.receipts.length && s.phase === 'baseline'
      ? el('ol', { class: 'notice tutorial', 'aria-label': 'How to work in the lab' },
        el('li', {}, 'Pick a device in the list (or the diagram).'),
        el('li', {}, 'Run checks on it. Each result is recorded as an observation.'),
        el('li', {}, 'Tick “Cite” on observations that support your answer.'),
        el('li', {}, 'Choose a diagnosis, a fix and a prediction, then submit. Nothing is timed.'))
      : null,
    el('div', { class: 'lab' },
      el('section', { 'aria-labelledby': 'net-h' },
        el('h2', { id: 'net-h' }, 'Network'),
        topology(sc),
        deviceList(sc),
        s.submitted ? null : probeBar(sc),
        el('h2', { id: 'obs-h' }, 'Observations'),
        el('p', { class: 'small' }, s.submitted ? 'Checks you ran in this scenario.' : 'Each check is recorded. Tick “Cite” on the ones that support your answer.'),
        transcript(),
      ),
      el('section', { 'aria-label': 'Coach and answer' },
        s.phase === 'practice' && !s.submitted ? coachPanel() : null,
        s.submitted ? null : answerPanel(sc),
      ),
    ),
  );
}

// --- topology diagram ---
function netOf(cidr) {
  const [ip] = cidr.split('/');
  const p = ip.split('.').map(Number);
  return `${p[0]}.${p[1]}.${p[2]}.${p[3] < 128 ? 0 : 128}/25`;
}

function layout(sc) {
  const client = sc.nodes.find((n) => n.id === sc.clientId);
  const home = netOf(client.addresses[0]);
  const cols = [[], [], []];
  for (const n of sc.nodes) {
    const nets = n.addresses.map(netOf);
    if (n.role === 'router') cols[1].push(n);
    else if (nets.includes(home)) cols[0].push(n);
    else cols[2].push(n);
  }
  cols[0].sort((a, b) => (a.id === sc.clientId ? -1 : b.id === sc.clientId ? 1 : 0));
  const W = 660;
  const rowH = 86;
  const H = Math.max(240, Math.max(...cols.map((c) => c.length)) * rowH + 70);
  const xs = [110, 330, 550];
  const pos = {};
  cols.forEach((c, ci) => c.forEach((n, i) => {
    const top = (H - c.length * rowH) / 2 + rowH / 2 + 10;
    pos[n.id] = { x: xs[ci], y: top + i * rowH };
  }));
  const remoteNets = [...new Set(cols[2].flatMap((n) => n.addresses.map(netOf)))];
  return { W, H, xs, pos, home, remote: remoteNets.join(', ') };
}

function topology(sc) {
  const L = layout(sc);
  const desc = `Diagram of ${sc.nodes.length} devices. The same devices are listed as buttons below the diagram.`;
  const s = svg('svg', { class: 'topo', viewBox: `0 0 ${L.W} ${L.H}`, role: 'img', 'aria-label': desc });
  s.append(
    svg('rect', { class: 'seg', x: 12, y: 12, width: 200, height: L.H - 24, rx: 10 }),
    svg('text', { class: 'seg-label', x: 22, y: 30 }, `your network ${L.home}`),
    svg('rect', { class: 'seg', x: 448, y: 12, width: 200, height: L.H - 24, rx: 10 }),
    svg('text', { class: 'seg-label', x: 458, y: 30 }, L.remote ? `remote ${L.remote}` : 'remote network'),
  );
  for (const e of sc.edges) {
    const a = L.pos[e.from];
    const b = L.pos[e.to];
    if (!a || !b) continue;
    s.append(svg('line', { class: 'edge', 'data-a': e.from, 'data-b': e.to, x1: a.x, y1: a.y, x2: b.x, y2: b.y }));
  }
  for (const n of sc.nodes) {
    const p = L.pos[n.id];
    const g = svg('g', { class: `node${state.selectedNode === n.id ? ' selected' : ''}`, 'data-id': n.id, transform: `translate(${p.x - 88},${p.y - 30})`, 'aria-hidden': 'true' },
      svg('rect', { width: 176, height: 60, rx: 8 }),
      svg('text', { class: 'role', x: 10, y: 16 }, n.role.toUpperCase()),
      svg('text', { x: 10, y: 34 }, n.label),
      svg('text', { class: 'ip', x: 10, y: 50 }, n.addresses.join(' · ')));
    g.addEventListener('click', () => selectNode(n.id));
    s.append(g);
  }
  return s;
}

function animateHops(hops) {
  const lines = [...document.querySelectorAll('.topo .edge')];
  lines.forEach((l) => l.classList.remove('hop-ok', 'hop-bad'));
  document.querySelectorAll('.topo .node.bad').forEach((n) => n.classList.remove('bad'));
  const step = reducedMotion() ? 0 : 260;
  hops.forEach((h, i) => {
    setTimeout(() => {
      const line = lines.find((l) => (l.dataset.a === h.from && l.dataset.b === h.to) || (l.dataset.a === h.to && l.dataset.b === h.from));
      if (line) line.classList.add(h.ok ? 'hop-ok' : 'hop-bad');
      else if (!h.ok) {
        const g = document.querySelector(`.topo .node[data-id="${CSS.escape(h.from)}"]`);
        if (g) g.classList.add('bad');
      }
    }, i * step);
  });
}

function selectNode(id) {
  state.selectedNode = id;
  render();
  const btn = document.querySelector(`.devices button[data-id="${CSS.escape(id)}"]`);
  if (btn) btn.focus();
}

function deviceList(sc) {
  return el('div', {},
    el('h3', { id: 'dev-h' }, 'Devices'),
    el('ul', { class: 'devices', 'aria-labelledby': 'dev-h' }, sc.nodes.map((n) => el('li', {},
      el('button', { type: 'button', 'data-id': n.id, 'aria-pressed': String(state.selectedNode === n.id), onclick: () => selectNode(n.id) },
        `${n.label} `, el('span', { class: 'visually-hidden' }, `(${n.role})`),
        el('span', { class: 'ip' }, `${n.role} · ${n.addresses.join(', ')}`))))));
}

function probeBar(sc) {
  const node = sc.nodes.find((n) => n.id === state.selectedNode);
  if (!node) return el('p', { class: 'probe-bar' }, 'Choose a device to see the checks you can run on it.');
  return el('div', { class: 'probe-bar', role: 'group', 'aria-label': `Checks on ${node.label}` },
    el('p', {}, el('strong', {}, node.label), ` · ${node.role}`),
    el('div', { class: 'row' }, node.probes.map((p) => el('button', { class: 'btn ghost small', type: 'button', onclick: () => probe(node, p) }, p.label))));
}

function probe(node, p) {
  const s = state.session;
  run(async () => {
    const data = await api('POST', '/api/action', { scenarioId: s.scenario.id, revision: s.revision, requestId: rid(), action: { type: 'probe', nodeId: node.id, probe: p.id } });
    adopt(data.session);
    render();
    animateHops(data.receipt.hops || []);
    say(`${p.label} on ${node.label}: ${data.receipt.observation}`);
  });
}

function transcript() {
  const s = state.session;
  if (!s.receipts.length) return el('p', { class: 'notice' }, 'No checks yet. Pick a device, then a check.');
  const max = s.scenario.maxEvidence;
  const cited = s.submitted ? new Set() : state.cited;
  return el('ol', { class: 'transcript', 'aria-labelledby': 'obs-h' }, [...s.receipts].reverse().map((r) => {
    const box = s.submitted ? null : el('label', {},
      el('input', {
        type: 'checkbox', checked: cited.has(r.id), disabled: !cited.has(r.id) && cited.size >= max,
        onchange: (e) => { if (e.target.checked) state.cited.add(r.id); else state.cited.delete(r.id); render(); },
      }), 'Cite');
    return el('li', { class: `receipt ${r.ok ? 'ok' : 'fail'}${cited.has(r.id) ? ' cited' : ''}` },
      el('div', {}, el('div', { class: 'rid' }, `#${r.id.slice(1)} · ${r.ok ? 'worked' : 'failed'}`), box),
      el('div', { class: 'obs' }, r.observation));
  }));
}

// --- coach ---
function coachPanel() {
  const s = state.session;
  let question = '';
  let pref = 'brief';
  const ask = () => run(async () => {
    const data = await api('POST', '/api/hint', { scenarioId: s.scenario.id, revision: s.revision, requestId: rid(), question, preference: pref });
    adopt(data.session);
    render();
    say(`New hint from the ${data.hint.source}.`);
  }, 'Asking the coach…');
  return el('section', { class: 'coach', 'aria-labelledby': 'coach-h' },
    el('h2', { id: 'coach-h' }, 'Coach'),
    el('p', { class: 'small' }, 'The coach asks questions and points at evidence. It does not know the answer and will not give one. Each hint goes one step further.'),
    s.hints.length ? el('ol', { class: 'transcript' }, s.hints.map((h) => el('li', { class: 'hint' },
      el('div', { class: 'src' }, `${h.source} · hint ${h.tier} of 3`),
      el('p', {}, h.hint),
      el('p', {}, el('em', {}, h.question)),
      h.nextProbeId ? el('p', { class: 'small' }, `Suggested check: ${describeProbe(h.nextProbeId)}`) : null))) : null,
    s.hintsLeft > 0
      ? el('form', { onsubmit: (e) => { e.preventDefault(); ask(); } },
        el('label', { for: 'q' }, 'Your question (optional)'),
        el('textarea', { id: 'q', rows: 2, maxlength: 280, oninput: (e) => { question = e.target.value; } }),
        el('div', { class: 'row', style: null },
          el('label', { for: 'pref' }, 'Style'),
          el('select', { id: 'pref', onchange: (e) => { pref = e.target.value; } }, el('option', { value: 'brief' }, 'Brief'), el('option', { value: 'step-by-step' }, 'Step by step')),
          el('button', { class: 'btn amber', type: 'submit' }, `Ask for a hint (${s.hintsLeft} left)`)))
      : el('p', {}, 'No hints left for this scenario.'));
}

function describeProbe(id) {
  const [nodeId, probeId] = id.split(':');
  const node = state.session.scenario.nodes.find((n) => n.id === nodeId);
  const p = node && node.probes.find((x) => x.id === probeId);
  return node && p ? `${p.label} on ${node.label}` : id;
}

// --- answer ---
function answerPanel(sc) {
  const a = state.answer;
  const s = state.session;
  const preview = (c) => run(async () => {
    const data = await api('POST', '/api/action', { scenarioId: sc.id, revision: s.revision, requestId: rid(), action: { type: 'preview', changeId: c.id } });
    state.previews[c.id] = data.preview;
    render();
    say(`Preview shown for: ${c.label}. A preview does not tell you whether the change works.`);
  });
  const filled = [a.diagnosisId, state.cited.size, a.changeIds.size, a.predictionId].filter(Boolean).length;
  return el('form', { 'aria-labelledby': 'ans-h', onsubmit: (e) => { e.preventDefault(); onSubmit(); } },
    el('h2', { id: 'ans-h' }, 'Your answer'),
    el('fieldset', { class: 'group' },
      el('legend', {}, '1. Diagnosis (30 points)'),
      sc.diagnosisOptions.map((d) => el('label', { class: 'choice' },
        el('input', { type: 'radio', name: 'diag', value: d.id, checked: a.diagnosisId === d.id, onchange: () => { a.diagnosisId = d.id; state.confirming = false; } }),
        el('span', {}, d.label)))),
    el('fieldset', { class: 'group' },
      el('legend', {}, '2. Evidence (30 points)'),
      el('p', { class: 'counter' }, `${state.cited.size} of ${sc.maxEvidence} observations cited. Tick “Cite” in the observation list.`),
      el('p', { class: 'small' }, 'Full marks need evidence for three things: what works, what fails, and why.')),
    el('fieldset', { class: 'group' },
      el('legend', {}, `3. Fix (25 points) · choose up to ${sc.maxChanges}`),
      sc.changeOptions.map((c) => el('div', {},
        el('label', { class: 'choice' },
          el('input', {
            type: 'checkbox', value: c.id, checked: a.changeIds.has(c.id), disabled: !a.changeIds.has(c.id) && a.changeIds.size >= sc.maxChanges,
            onchange: (e) => { if (e.target.checked) a.changeIds.add(c.id); else a.changeIds.delete(c.id); state.confirming = false; render(); },
          }),
          el('span', {}, c.label)),
        el('button', { class: 'btn ghost small', type: 'button', onclick: () => preview(c), 'aria-label': `Preview the settings this changes: ${c.label}` }, 'Preview settings'),
        state.previews[c.id] ? previewBox(state.previews[c.id]) : null))),
    el('fieldset', { class: 'group' },
      el('legend', {}, '4. Prediction (15 points): after your fix, what will you see?'),
      sc.predictionOptions.map((p) => el('label', { class: 'choice' },
        el('input', { type: 'radio', name: 'pred', value: p.id, checked: a.predictionId === p.id, onchange: () => { a.predictionId = p.id; state.confirming = false; } }),
        el('span', {}, p.label)))),
    state.confirming
      ? el('div', { class: 'notice', role: 'alert' },
        el('p', {}, `Submit now? ${filled} of 4 parts answered. Parts you leave empty show as “not attempted”. You cannot change the answer after submitting.`),
        el('div', { class: 'row' },
          el('button', { class: 'btn teal', type: 'button', onclick: () => doSubmit() }, 'Confirm and submit'),
          el('button', { class: 'btn ghost', type: 'button', onclick: () => { state.confirming = false; render(); } }, 'Keep working')))
      : el('button', { class: 'btn', type: 'submit' }, 'Submit answer'));
}

function previewBox(p) {
  return el('div', { class: 'preview' },
    el('div', {}, p.note),
    p.lines.map((l) => el('div', {}, `${l.node} · ${l.field}: ${l.before} → ${l.after}`)));
}

function onSubmit() {
  state.confirming = true;
  render();
  const btn = document.querySelector('.notice .btn.teal');
  if (btn) btn.focus();
}

function doSubmit() {
  const s = state.session;
  const a = state.answer;
  run(async () => {
    const data = await api('POST', '/api/submit', {
      scenarioId: s.scenario.id, revision: s.revision, requestId: rid(),
      answer: { diagnosisId: a.diagnosisId, evidence: [...state.cited], changeIds: [...a.changeIds], predictionId: a.predictionId },
    });
    adopt(data.session);
    render();
    say(`Submitted. Score: ${data.result.total} out of 100.`);
    focusMain();
  }, 'Grading in the simulator…');
}

// --- result ---
const PARTS = [['diagnosis', 'Diagnosis', 30], ['evidence', 'Evidence', 30], ['correction', 'Fix', 25], ['prediction', 'Prediction', 15]];
function resultTable(result) {
  return el('table', {},
    el('thead', {}, el('tr', {}, el('th', { scope: 'col' }, 'Part'), el('th', { scope: 'col' }, 'Score'), el('th', { scope: 'col' }, 'Why'))),
    el('tbody', {}, PARTS.map(([k, label, max]) => el('tr', {},
      el('th', { scope: 'row' }, label),
      el('td', { class: 'num' }, result.parts[k] == null ? 'not attempted' : `${result.parts[k]} / ${max}`),
      el('td', {}, el('ul', { class: 'reasons' }, result.reasons.filter((r) => r.part === k).map((r) => el('li', {}, r.text))))))));
}

function resultPanel() {
  const s = state.session;
  const r = s.result;
  const next = { baseline: ['practice', 'Continue to practice (coach on)'], practice: ['transfer', 'Switch the coach off and go to transfer'], transfer: ['review', 'See my evidence map'] }[s.phase];
  const go = (to) => run(async () => {
    const data = await api('POST', '/api/advance', { revision: s.revision, requestId: rid(), to });
    adopt(data.session);
    render();
    focusMain();
  });
  return el('section', { class: 'card', 'aria-labelledby': 'res-h', style: null },
    el('h2', { id: 'res-h' }, 'Result'),
    el('div', { class: 'score' }, el('span', { class: 'big' }, String(r.total)), el('span', {}, 'out of 100')),
    el('p', {}, r.fixedInSimulator ? 'In the simulator, your fix makes the app open by name.' : 'In the simulator, the app still does not open by name with your fix.'),
    resultTable(r),
    el('div', { class: 'row' },
      el('button', { class: `btn ${s.phase === 'practice' ? 'teal' : ''}`, type: 'button', onclick: () => go(next[0]) }, next[1]),
      s.phase === 'practice' && s.retriesLeft > 0 ? el('button', { class: 'btn ghost', type: 'button', onclick: () => go('retry') }, `Practise again on a new variant (${s.retriesLeft} left)`) : null));
}

function independenceSwitch() {
  const wrap = el('section', { class: 'switch', 'aria-labelledby': 'sw-h' },
    el('h1', { id: 'sw-h' }, 'Your turn — new scenario, same underlying skill'),
    el('div', { class: 'toggle', 'aria-hidden': 'true' }, el('span', {}, 'COACH'), el('span', { class: 'knob' }), el('span', { class: 'sw-label' }, 'ON')),
    el('p', {}, 'The coach is now off. The next network has different devices and addresses. Nothing you see there has been shown to you before.'),
    el('p', { class: 'small' }, 'This transfer score is the one that shows what you can do on your own.'),
    el('button', { class: 'btn teal', type: 'button', onclick: () => { state.showSwitch = false; render(); focusMain(); say('Transfer started. Coach off.'); } }, 'Start transfer'));
  setTimeout(() => {
    wrap.classList.add('off');
    const l = wrap.querySelector('.sw-label');
    if (l) l.textContent = 'OFF';
  }, reducedMotion() ? 0 : 500);
  return wrap;
}

// --- review ---
const STATUS_CLASS = { 'demonstrated in this attempt': 's-demo', 'needs practice': 's-need', 'not tested': 's-none' };
const STATUS_MARK = { 'demonstrated in this attempt': '✓ shown on your own', 'needs practice': '! needs practice', 'not tested': '– not tested' };

function reviewView() {
  const wrap = el('div', {}, el('h1', {}, 'Evidence map'), el('p', {}, 'Loading your report…'));
  api('GET', '/api/report').then((data) => {
    state.report = data.report;
    wrap.replaceChildren(...reviewContent(data.report));
    focusMain();
  }).catch((e) => say(e.message, true));
  return wrap;
}

function reviewContent(rep) {
  const m = rep.metrics;
  const download = () => {
    const blob = new Blob([JSON.stringify(rep, null, 2)], { type: 'application/json' });
    const a = el('a', { href: URL.createObjectURL(blob), download: 'offscript-report.json' });
    document.body.append(a);
    a.click();
    a.remove();
  };
  const startOver = () => run(async () => {
    await api('DELETE', '/api/session');
    state.session = null;
    state.report = null;
    render();
    focusMain();
    say('Session deleted.');
  });
  return [
    el('h1', {}, 'Evidence map'),
    el('p', {}, `${rep.demo ? 'Demo session · ' : ''}What you showed on your own, and what the coach helped with.`),
    el('div', { class: 'metrics' },
      el('div', { class: 'metric teal' }, el('div', { class: 'k' }, 'B · baseline, alone'), el('div', { class: 'v' }, m.B ?? '—')),
      el('div', { class: 'metric amber' }, el('div', { class: 'k' }, 'P · practice, coached'), el('div', { class: 'v' }, m.P ?? '—')),
      el('div', { class: 'metric teal' }, el('div', { class: 'k' }, 'T · transfer, alone'), el('div', { class: 'v' }, m.T ?? '—')),
      el('div', { class: 'metric' }, el('div', { class: 'k' }, 'T − B · change on your own'), el('div', { class: 'v' }, signed(m.transferMinusBaseline))),
      el('div', { class: 'metric' }, el('div', { class: 'k' }, 'P − T · drop without the coach'), el('div', { class: 'v' }, signed(m.practiceMinusTransfer)))),
    el('p', { class: 'small' }, m.note),
    rep.revisit
      ? el('section', { class: 'notice', 'aria-labelledby': 'rv-h' },
        el('h2', { id: 'rv-h' }, `Revisit first: ${rep.revisit.label}`),
        el('p', {}, rep.revisit.unlocks.length ? `It comes before: ${rep.revisit.unlocks.join(', ')}. Strengthen this one and the rest gets easier.` : 'This is the skill to work on next.'),
        el('button', { class: 'btn teal', type: 'button', onclick: () => practiseAgain(rep.family) }, 'Practise this fault family again'))
      : (m.T != null ? el('p', { class: 'notice' }, 'Every skill tested in the transfer scenario was shown on your own. Try another fault family next.') : null),
    el('h2', {}, 'Skills shown in the transfer scenario'),
    skillDag(rep),
    skillTable(rep),
    el('h2', {}, 'Every attempt'),
    rep.attempts.map((a) => el('details', { class: 'card', style: null },
      el('summary', {}, `${a.label} · ${a.title} · ${a.total}/100 · ${a.coachHintsUsed} hint${a.coachHintsUsed === 1 ? '' : 's'} · ${a.checksRun} checks`),
      resultTable({ parts: a.parts, reasons: a.reasons }))),
    el('div', { class: 'row', style: null },
      el('button', { class: 'btn', type: 'button', onclick: download }, 'Download report (JSON)'),
      el('button', { class: 'btn ghost', type: 'button', onclick: () => window.print() }, 'Print'),
      el('button', { class: 'btn danger', type: 'button', onclick: startOver }, 'Delete my session and start again')),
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

function skillDag(rep) {
  const { skills, edges } = rep.skillGraph;
  const depth = {};
  const parents = (id) => edges.filter(([, b]) => b === id).map(([a]) => a);
  const d = (id) => (depth[id] ??= parents(id).length ? 1 + Math.max(...parents(id).map(d)) : 0);
  skills.forEach((s) => d(s.id));
  const layers = [];
  skills.forEach((s) => (layers[depth[s.id]] ??= []).push(s));
  const W = 660;
  const H = layers.length * 100 + 20;
  const pos = {};
  layers.forEach((layer, li) => layer.forEach((s, i) => { pos[s.id] = { x: (W / (layer.length + 1)) * (i + 1), y: 50 + li * 100 }; }));
  const g = svg('svg', { class: 'dag', viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': 'Skill graph. The same information is in the table below.' },
    svg('defs', {}, svg('marker', { id: 'arrow', viewBox: '0 0 10 10', refX: 9, refY: 5, markerWidth: 7, markerHeight: 7, orient: 'auto-start-reverse' }, svg('path', { d: 'M0,0 L10,5 L0,10 z', fill: '#9a927f' }))));
  for (const [a, b] of edges) g.append(svg('line', { class: 'edge', x1: pos[a].x, y1: pos[a].y + 24, x2: pos[b].x, y2: pos[b].y - 26 }));
  for (const s of skills) {
    const st = rep.skillsTransfer[s.id];
    const p = pos[s.id];
    g.append(svg('g', { class: STATUS_CLASS[st], transform: `translate(${p.x - 100},${p.y - 24})` },
      svg('rect', { width: 200, height: 48 }),
      svg('text', { x: 10, y: 20 }, s.label.length > 30 ? `${s.label.slice(0, 29)}…` : s.label),
      svg('text', { class: 'st', x: 10, y: 38 }, STATUS_MARK[st])));
  }
  return g;
}

function skillTable(rep) {
  return el('table', {},
    el('caption', { class: 'visually-hidden' }, 'Skill status in baseline and transfer'),
    el('thead', {}, el('tr', {}, el('th', { scope: 'col' }, 'Skill'), el('th', { scope: 'col' }, 'Baseline (alone)'), el('th', { scope: 'col' }, 'Transfer (alone, new network)'))),
    el('tbody', {}, rep.skillGraph.skills.map((s) => el('tr', {},
      el('th', { scope: 'row' }, s.label),
      el('td', {}, STATUS_MARK[rep.skillsBaseline[s.id]]),
      el('td', {}, STATUS_MARK[rep.skillsTransfer[s.id]])))));
}

// ---------- boot ----------
initPrefs();
api('GET', '/api/config').then((c) => { state.config = c; if (!state.session) render(); }).catch(() => {});
refresh();
