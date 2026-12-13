// Browser check: plays whole sessions in real Chrome against the real server and
// looks at what a DOM-only test cannot see: layout, focus, contrast, speed and
// what happens when the graphics or the server go away.
//
//   npm install --no-save playwright-core      (drives the Chrome you already have)
//   npm run ui:browser                         all four parts, about eight minutes
//   npm run ui:browser -- layouts              one part: layouts, robust, contrast or speed
//   npm run ui:browser -- layouts --shots out  also save screenshots
//
// It is a scripted check. It does not replace a person, a phone or a screen reader.
import { mkdirSync } from 'node:fs';
import { createApp } from '../src/server/app.js';
import { current } from '../src/core/session.js';

const { chromium } = await import('playwright-core').catch(() => {
  console.error('playwright-core is not installed. Run: npm install --no-save playwright-core');
  process.exit(2);
});

const args = process.argv.slice(2);
const shotsAt = args.indexOf('--shots');
const shots = shotsAt >= 0 ? args.splice(shotsAt, 2)[1] : null;
const parts = args.length ? args : ['layouts', 'robust', 'contrast', 'speed'];
if (shots) mkdirSync(shots, { recursive: true });

let passed = 0;
let failed = 0;
const check = (ok, text, detail = '') => { if (ok) passed += 1; else failed += 1; console.log(`${ok ? 'ok' : 'FAIL'} - ${text}${!ok && detail ? `: ${detail}` : ''}`); };
const BUTTON = { config: 'Read configuration', resolve: 'Look up the app name', reach: 'Ping from the student laptop', service: 'Open the app' };
const PHONE = { hasTouch: true, isMobile: true, deviceScaleFactor: 2 };

// ---------- playing the lab ----------
async function open(context = {}, { prefs, init } = {}) {
  const { server, store } = createApp({ env: { NODE_ENV: 'test', OFFSCRIPT_SECRET: 'browser-check', OFFSCRIPT_RATE_PER_MIN: '5000' } });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const url = `http://127.0.0.1:${server.address().port}/`;
  const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--ignore-gpu-blocklist', ...(process.platform === 'win32' ? ['--use-angle=d3d11'] : [])] });
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, ...context });
  if (prefs) await ctx.addInitScript((v) => localStorage.setItem('offscript-prefs', v), JSON.stringify(prefs));
  if (init) await ctx.addInitScript(init);
  const p = await ctx.newPage();
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  // The first request asks for a session that does not exist yet, so one 401 is expected.
  p.on('console', (m) => { if (['error', 'warning'].includes(m.type()) && !m.text().includes('401')) errors.push(m.text().slice(0, 200)); });
  const session = async () => { const id = (await ctx.cookies(url)).find((c) => c.httpOnly).value; return store.get(id) || store.get(id.split('.')[0]); };
  return { p, ctx, url, server, session, errors, close: async () => { await browser.close(); server.close(); server.closeAllConnections(); } };
}
async function begin({ p, url }, family = 'gateway') {
  await p.goto(url);
  await p.waitForSelector('form.card');
  await p.check(`input[value=${family}]`);
  await p.click('text=Take the two-minute tour'); // a demo session, so every run sees the same networks
  await p.waitForSelector('.devices button');
}
// Answers from the server-side key, which only this in-process test can read.
async function solve({ p, session }, { evidence = 3, fix = true } = {}, pause = 60) {
  const { key, changeIdToKey } = current(await session()).scenario.private;
  for (const group of key.groups.slice(0, evidence)) {
    const [node, probe] = group.probes[0];
    const before = await p.locator('.receipt').count();
    await p.click(`.devices button[data-id="${node}"]`);
    await p.click(`.probe-bar .btn:text-is("${BUTTON[probe]}")`);
    await p.waitForFunction((n) => document.querySelectorAll('.receipt').length > n, before);
    await p.waitForTimeout(pause);
  }
  for (let i = 0; i < evidence; i += 1) await p.locator('.receipt input:not(:checked)').first().click();
  await p.click('#tab-diagnosis');
  await p.check(`input[name=diag][value="${key.diagnoses[0]}"]`);
  await p.click('#tab-fix');
  await p.check(`.fix input[value="${Object.entries(changeIdToKey).find(([, k]) => (k === key.validChanges[0]) === fix && (fix || !key.validChanges.includes(k)))[0]}"]`);
  await p.click('#tab-prediction');
  await p.check(`input[name=pred][value="${key.prediction}"]`);
}
async function submit({ p }) {
  await p.click('form.answer .answer-foot button[type=submit]');
  await p.click('.notice .btn.teal');
  await p.waitForSelector('.score .big');
  return p.textContent('.score .big');
}

// ---------- layouts ----------
const sideways = (p) => p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
const collisions = (p) => p.evaluate(() => {
  const seen = (n) => { const c = getComputedStyle(n); return c.visibility !== 'hidden' && c.display !== 'none'; };
  const all = [...document.querySelectorAll('.has-stage .floor .devices button, .set .tags > *')].filter(seen).map((n) => [n.textContent.slice(0, 24), n.getBoundingClientRect()]);
  const hits = [];
  all.forEach(([name, a], i) => all.slice(i + 1).forEach(([other, b]) => {
    if (Math.min(a.right, b.right) - Math.max(a.left, b.left) > 4 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 4) hits.push(`${name} / ${other}`);
  }));
  return hits.join('; ');
});
const smallTargets = (p) => p.evaluate(() => [...document.querySelectorAll('button, a[href], select, textarea, summary, label.choice, label.cite')]
  .filter((n) => n.offsetParent && !n.closest('.skip'))
  .filter((n) => { const b = n.getBoundingClientRect(); return b.width && (b.height < 43.5 || b.width < 43.5); }).map((n) => n.textContent.slice(0, 24)).join('; '));

async function layout(name, context, { stage = true, family, pause = 1500, wait = 1800, ...opts } = {}) {
  const t = await open(context, opts);
  const { p } = t;
  const shot = (n) => shots && p.screenshot({ path: `${shots}/${name.replace(/\W+/g, '-')}-${n}.png` });
  try {
    await p.goto(t.url); await p.waitForSelector('form.card'); await p.waitForTimeout(wait); await shot('1-landing');
    check(await sideways(p) <= 0, `${name}: landing has no sideways scroll`);
    await begin(t, family); await p.waitForTimeout(1200);
    const is3d = await p.evaluate(() => document.documentElement.classList.contains('has-stage'));
    check(is3d === stage, `${name}: ${stage ? '3D stage' : 'flat diagram'} is used`, stage ? 'no hardware graphics? the flat diagram took over' : '');
    await solve(t, { evidence: 2, fix: false }, pause);
    await p.evaluate(() => document.querySelector('#tab-evidence').click());
    let hit = await collisions(p); check(!hit, `${name}: labels do not collide right after a redraw`, hit); await shot('2-lab');
    check(await sideways(p) <= 0, `${name}: lab has no sideways scroll`);
    const small = await smallTargets(p); check(!small, `${name}: targets are at least 44 px`, small);
    const score = await submit(t); check(score === '65', `${name}: two groups and no working fix score 65`, score); await p.waitForTimeout(700); await shot('3-result');
    check(await p.evaluate(() => { const b = document.getElementById('res-h').getBoundingClientRect(); return b.top >= 0 && b.top < innerHeight * 0.6; }), `${name}: the result is in view after submitting`);
    await p.click('.result .btn.primary'); await p.waitForSelector('.coach'); await p.click('.coach button[type=submit]'); await p.waitForSelector('.hint'); await p.waitForTimeout(wait); await shot('4-practice');
    hit = await collisions(p); check(!hit, `${name}: practice labels do not collide`, hit);
    await solve(t); await submit(t); await p.click('button:has-text("Switch the coach off")'); await p.waitForSelector('.switch'); await p.waitForTimeout(wait * 2); await shot('5-switch');
    check(await sideways(p) <= 0, `${name}: switch has no sideways scroll`);
    await p.click('button:has-text("Start transfer")'); await p.waitForSelector('.devices button'); await solve(t);
    const last = await submit(t); check(last === '100', `${name}: a full transfer answer scores 100`, last);
    await p.click('.result .btn.primary'); await p.waitForSelector('.metrics'); await p.waitForTimeout(wait); await shot('6-map');
    check(await sideways(p) <= 0, `${name}: map has no sideways scroll`);
    check(!t.errors.length, `${name}: no console errors`, t.errors.join(' | '));
  } catch (e) { check(false, `${name}: finished the session`, e.message.slice(0, 300)); }
  await t.close();
}
const size = (width, height) => ({ viewport: { width, height } });
const quick = { pause: 60, wait: 300 };
const noWebgl = () => { delete window.WebGL2RenderingContext; const get = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (kind, ...a) { return /webgl/.test(kind) ? null : get.call(this, kind, ...a); }; };
async function layouts() {
  await layout('laptop 1280x720', size(1280, 720));
  await layout('short laptop 1366x650', size(1366, 650));
  await layout('short window 1280x600', size(1280, 600));
  await layout('zoomed laptop 1152x720', size(1152, 720));
  await layout('desktop 1920x1080', size(1920, 1080));
  await layout('small 1024x768', size(1024, 768));
  await layout('tablet 820x1180', { ...size(820, 1180), hasTouch: true, isMobile: true });
  await layout('phone 390x844', { ...size(390, 844), ...PHONE });
  await layout('phone 360x740, flat', { ...size(360, 740), ...PHONE }, { prefs: { view: 'flat' }, stage: false, ...quick });
  await layout('flat diagram', {}, { prefs: { view: 'flat', pointer: 'system' }, stage: false, ...quick });
  await layout('no WebGL', {}, { init: noWebgl, stage: false, ...quick });
  await layout('large text', {}, { prefs: { text: 'large' } });
  await layout('high contrast', {}, { prefs: { contrast: 'high' } });
  await layout('reduced motion', { reducedMotion: 'reduce' }, quick);
  for (const family of ['dns', 'service']) {
    await layout(`${family}, laptop`, size(1280, 720), { family });
    await layout(`${family}, phone`, { ...size(390, 844), ...PHONE }, { family });
  }
}

// ---------- keyboard, failures, switching views ----------
const focused = (p) => p.evaluate(() => { const a = document.activeElement; if (a === document.body) return ''; return `${a.tagName.toLowerCase()}[${a.getAttribute('role') || ''}]:${(a.getAttribute('aria-label') || a.textContent || a.name || '').trim()}`; });
async function robust() {
  let t = await open(); let { p } = t;
  const key = (k) => p.keyboard.press(k);
  const tabTo = async (re) => { for (let i = 0; i < 60; i += 1) { await key('Tab'); if (re.test(await focused(p))) return true; } return false; };
  await p.goto(t.url); await p.waitForSelector('form.card'); await p.waitForTimeout(600);
  await key('Tab'); check(/Skip to main/.test(await focused(p)), 'keyboard: the first stop is the skip link');
  check(await tabTo(/Coach light/), 'keyboard: the coach light is reachable');
  await key('Space'); check(await p.getAttribute('.lamp', 'aria-checked') === 'false', 'keyboard: Space switches the light');
  check(await tabTo(/Try the lab/), 'keyboard: Try the lab is reachable'); await key('Enter'); await p.waitForSelector('.devices button'); await p.waitForTimeout(700);
  check(/^h1/.test(await focused(p)), 'keyboard: focus moves to the new heading');
  check(await tabTo(/^button.*(files|share|dns)/), 'keyboard: devices are buttons'); await key('Enter');
  check(await tabTo(/^button.*(Ping|Look up|Read)/), 'keyboard: checks follow the device'); await key('Enter'); await p.waitForSelector('.receipt'); await p.waitForTimeout(300);
  check(/Ping|Look up|Read/.test(await focused(p)), 'keyboard: focus stays on the check after running it');
  check(await tabTo(/\[tab\]:Evidence/), 'keyboard: the tabs are reachable'); await key('ArrowRight'); check(/\[tab\]:Diagnosis/.test(await focused(p)), 'keyboard: arrows move between tabs'); await key('Home');
  check(await tabTo(/Cite/), 'keyboard: Cite is reachable'); await key('Space'); await p.waitForTimeout(60); check(await p.locator('.receipt input:checked').count() === 1, 'keyboard: Space cites');
  check(await tabTo(/Submit answer/), 'keyboard: Submit is reachable'); await key('Enter'); await p.waitForTimeout(60); check(/Confirm and submit/.test(await focused(p)), 'keyboard: focus moves to the confirmation');
  await key('Enter'); await p.waitForSelector('#res-h'); await p.waitForTimeout(200); check(/^h2.*Result/.test(await focused(p)), 'keyboard: focus moves to the result');
  await t.close();

  t = await open(); ({ p } = t); await begin(t, 'dns'); await p.waitForTimeout(1200);
  await p.evaluate(() => document.querySelector('.set canvas').getContext('webgl2').getExtension('WEBGL_lose_context').loseContext()); await p.waitForTimeout(600);
  check(await p.evaluate(() => !document.documentElement.classList.contains('has-stage') && Boolean(document.querySelector('.set svg.topo'))), 'graphics lost: the flat diagram takes over');
  await solve(t); check(await submit(t) === '100', 'graphics lost: the scenario can still be finished'); await t.close();

  t = await open(); ({ p } = t); await begin(t, 'service'); await p.waitForTimeout(800);
  await p.click('form.answer .answer-foot button[type=submit]'); await p.dblclick('.notice .btn.teal'); await p.waitForSelector('#res-h'); await p.waitForTimeout(300);
  check(!(await p.locator('.status.error.show').count()), 'double click on confirm submits once');
  t.server.close(); t.server.closeAllConnections(); await p.click('.result .btn'); await p.waitForTimeout(1200);
  check(/did not answer/.test(await p.textContent('#status')), 'server down: a plain message');
  check(!(await p.evaluate(() => document.documentElement.classList.contains('busy'))), 'server down: the page is usable again'); await t.close();

  t = await open(); ({ p } = t); await p.goto(t.url); await p.waitForSelector('form.card');
  const first = await p.evaluate(() => [...document.querySelectorAll('.btn.primary')].filter((n) => { const r = n.getBoundingClientRect(); return r.width && r.bottom <= innerHeight; }).map((n) => n.textContent));
  check(first.length === 1 && first[0] === 'Try the lab', 'landing: one main button on the first screen', first.join(', '));
  const tour = () => p.textContent('#tour');
  await begin(t); check(/Tour 1 of 5/.test(await tour()), 'tour: step 1 shows in baseline');
  await p.click('text=Skip to practice'); await p.waitForSelector('.coach'); check(/Tour 2 of 5/.test(await tour()), 'tour: step 2 shows in practice'); await p.click('text=Skip to the switch'); await p.waitForSelector('.switch'); await p.waitForTimeout(3500);
  await p.click('button:has-text("Start transfer")'); await p.waitForSelector('.devices button'); await solve(t); await submit(t); await p.click('.result .btn.primary'); await p.waitForSelector('.metrics');
  check(/Tour 5 of 5 .*skipped ahead/.test(await tour()), 'tour: the last step says the skipped parts cannot be compared', await tour());
  const gaps = await p.textContent('.gaps'); check((gaps.match(/nothing to compare/g) || []).length === 2 && !/100/.test(gaps), 'skip ahead: no difference is shown for attempts handed in blank', gaps);
  check((await p.$$eval('.metric .v', (n) => n.map((x) => x.textContent))).slice(0, 2).every((v) => v === '–'), 'skip ahead: blank attempts show a dash, not a zero');
  await p.click('#tour button'); await p.waitForSelector('.devices button'); check(await p.evaluate(() => document.getElementById('tour').hidden) && !(await t.session()).demo, 'tour: "Try it for real" leaves the tour and starts a normal session'); await t.close();

  t = await open(); ({ p } = t); await begin(t); await solve(t); await submit(t); await p.reload(); await p.waitForSelector('.score .big'); await p.waitForTimeout(1500);
  check(await p.evaluate(() => [...document.querySelectorAll('.devices .st')].some((n) => n.textContent === 'The app opens here')), 'reload: the result and the lit stage come back');
  await p.click('#prefs-toggle'); await p.check('input[name=view][value=flat]'); await p.waitForTimeout(300); check(await p.evaluate(() => Boolean(document.querySelector('.set svg.topo')) && !document.querySelector('.set canvas')), 'display: 3D to flat without a reload');
  await p.check('input[name=view][value=stage]'); await p.waitForTimeout(1500); check(await p.evaluate(() => Boolean(document.querySelector('.set canvas')) && !document.querySelector('.set svg.topo')), 'display: flat back to 3D');
  check(!t.errors.length, 'display: no console errors', t.errors.join(' | ')); await t.close();
}

// ---------- contrast, measured from pixels so text over the 3D stage counts too ----------
async function contrastOf(p, name) {
  const items = await p.evaluate(() => {
    const out = [];
    const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    while (walk.nextNode()) {
      const n = walk.currentNode; const e = n.parentElement;
      if (!n.textContent.trim() || e.closest('.compact .ip, .visually-hidden, [hidden], .status, .skip')) continue;
      const s = getComputedStyle(e); const range = document.createRange(); range.selectNodeContents(n); const b = range.getBoundingClientRect();
      if (!b.width || s.visibility === 'hidden' || b.bottom < 0 || b.top > innerHeight || b.left > innerWidth) continue;
      const top = document.elementFromPoint(Math.min(innerWidth - 1, b.x + b.width / 2), Math.min(innerHeight - 1, b.y + b.height / 2));
      if (top && !e.contains(top) && !top.contains(e) && !e.closest('svg')) continue; // under another element
      let alpha = 1; for (let q = e; q; q = q.parentElement) alpha *= +getComputedStyle(q).opacity;
      if (alpha) out.push({ text: n.textContent.trim().slice(0, 40), color: e instanceof SVGElement ? s.fill : s.color, alpha, size: parseFloat(s.fontSize), weight: +s.fontWeight, x: b.x, y: b.y, w: b.width, h: b.height });
    }
    const sheet = new CSSStyleSheet();
    sheet.replaceSync('* { color: transparent !important; text-shadow: none !important; -webkit-text-fill-color: transparent !important; } svg text { fill: transparent !important; } .lens { display: none !important; }');
    document.adoptedStyleSheets = [sheet];
    return out;
  });
  await p.waitForTimeout(300);
  const png = (await p.screenshot()).toString('base64');
  const low = await p.evaluate(async ([data, list]) => {
    document.adoptedStyleSheets = [];
    const part = (v) => { const c = v / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
    const lum = (c) => 0.2126 * part(c[0]) + 0.7152 * part(c[1]) + 0.0722 * part(c[2]);
    const img = new Image(); img.src = `data:image/png;base64,${data}`; await img.decode();
    const g = new OffscreenCanvas(img.width, img.height).getContext('2d'); g.drawImage(img, 0, 0);
    const bad = [];
    for (const it of list) {
      const x = Math.max(0, it.x); const y = Math.max(0, it.y); const w = Math.min(img.width - x, it.w); const h = Math.min(img.height - y, it.h);
      if (w < 2 || h < 2) continue;
      const d = g.getImageData(x, y, w, h).data; const behind = [];
      for (let i = 0; i < d.length; i += 16) behind.push(lum([d[i], d[i + 1], d[i + 2]]));
      behind.sort((a, b) => a - b);
      const at = (q) => behind[Math.min(behind.length - 1, Math.floor(behind.length * q))];
      const m = it.color.match(/[\d.]+/g).map(Number); const a = (m[3] ?? 1) * it.alpha; const ink = lum(m) * a + at(0.5) * (1 - a);
      const ratio = Math.min(...[0.1, 0.5, 0.9].map((q) => (Math.max(ink, at(q)) + 0.05) / (Math.min(ink, at(q)) + 0.05)));
      const need = it.size >= 24 || (it.size >= 18.66 && it.weight >= 700) ? 3 : 4.5;
      if (ratio < need) bad.push(`${ratio.toFixed(2)} "${it.text}"`);
    }
    return bad;
  }, [png, items]);
  check(!low.length, `contrast, ${name}: ${items.length} pieces of text`, low.join('; '));
  return items.length;
}
async function contrast() {
  let total = 0;
  for (const [name, prefs] of [['standard', null], ['high contrast', { contrast: 'high' }], ['flat', { view: 'flat' }]]) {
    const t = await open({}, { prefs }); const { p } = t;
    const at = async (view, wait = 300) => { await p.waitForTimeout(wait); total += await contrastOf(p, `${name}, ${view}`); };
    await p.goto(t.url); await p.waitForSelector('form.card'); await at('landing, coach on', 2500); await at('landing, coach off', 7500);
    for (const y of [900, 1700, 2600]) { await p.evaluate((v) => scrollTo(0, v), y); await at(`landing at ${y}`); }
    await begin(t); await solve(t, { evidence: 2, fix: false }, 1500);
    for (const tab of ['evidence', 'diagnosis', 'fix', 'prediction']) { await p.click(`#tab-${tab}`); await at(`${tab} tab`); }
    await submit(t); await at('result', 1600); await p.click('.result .btn.primary'); await p.waitForSelector('.coach'); await at('practice', 2600);
    for (let i = 1; i <= 3; i += 1) { await p.click('.coach button[type=submit]'); await p.waitForFunction((n) => document.querySelectorAll('.hint').length === n, i); }
    await at('practice, lamp pointing', 1600); await solve(t, {}, 1500); await submit(t); await at('practice result', 3000);
    await p.click('button:has-text("Switch the coach off")'); await at('switch', 4600); await p.click('button:has-text("Start transfer")'); await p.waitForSelector('.devices button'); await solve(t); await submit(t);
    await p.click('.result .btn.primary'); await p.waitForSelector('.metrics'); await at('map', 3200); await p.evaluate(() => scrollTo(0, 800)); await at('map, lower half');
    await t.close();
  }
  console.log(`     ${total} pieces of text measured`);
}

// ---------- speed, drawing only when needed, and the lens ----------
async function speed() {
  const t = await open({}, { init: () => {
    window.drawn = 0;
    for (const f of ['drawArrays', 'drawElements']) { const real = WebGL2RenderingContext.prototype[f]; WebGL2RenderingContext.prototype[f] = function (...a) { window.drawn += 1; return real.apply(this, a); }; }
  } });
  const { p } = t;
  const frames = (ms) => p.evaluate((span) => new Promise((done) => { const gaps = []; let last = performance.now(); const end = last + span; const tick = (now) => { gaps.push(now - last); last = now; if (now < end) requestAnimationFrame(tick); else { gaps.shift(); gaps.sort((a, b) => a - b); done(`median ${gaps[gaps.length >> 1].toFixed(1)} ms, 95% under ${gaps[Math.floor(gaps.length * 0.95)].toFixed(1)} ms, worst ${gaps[gaps.length - 1].toFixed(1)} ms`); } }; requestAnimationFrame(tick); }), ms);
  const idle = async () => { const a = await p.evaluate(() => window.drawn); await p.waitForTimeout(2000); return await p.evaluate(() => window.drawn) - a; };
  await p.goto(t.url); await p.waitForSelector('form.card'); await p.waitForTimeout(2500);
  console.log('     page load:', await p.evaluate(() => { const all = [...performance.getEntriesByType('navigation'), ...performance.getEntriesByType('resource')]; return `${all.length} requests, ${Math.round(all.reduce((s, r) => s + r.transferSize, 0) / 1024)} KB, first content after ${Math.round(performance.getEntriesByName('first-contentful-paint')[0].startTime)} ms`; }));
  console.log('     graphics:', await p.evaluate(() => { const g = document.createElement('canvas').getContext('webgl2'); const e = g && g.getExtension('WEBGL_debug_renderer_info'); return e ? g.getParameter(e.UNMASKED_RENDERER_WEBGL) : 'unknown'; }));
  console.log('     landing, lamp and checks playing:', await frames(4000));
  await begin(t); await p.waitForTimeout(2500); await p.mouse.move(300, 400); await p.waitForTimeout(2500);
  let n = await idle(); check(n === 0, 'an idle lab draws nothing', `${n} draw calls in 2 s`);
  await p.click('.devices button[data-id=files]'); const flight = frames(2400); await p.click('.probe-bar .btn >> nth=1'); console.log('     lab, a check travelling:', await flight);
  const hover = frames(2500); for (let i = 0; i < 60; i += 1) { await p.mouse.move(200 + i * 10, 300 + Math.sin(i / 5) * 120); await p.waitForTimeout(28); } console.log('     lab, pointer moving over the stage:', await hover);
  const style = (sel, prop) => p.evaluate(([s, k]) => getComputedStyle(document.querySelector(s))[k], [sel, prop]);
  check(await p.locator('canvas.lens').count() === 1, 'lens: exactly one');
  check(await style('canvas.lens', 'pointerEvents') === 'none', 'lens: never takes a click');
  check(await style('.receipt .obs', 'cursor') === 'text', 'lens: the text cursor stays over observations');
  const b = await p.locator('.btn.primary').first().boundingBox(); const lean = () => p.evaluate(() => document.querySelector('.btn.primary').style.translate);
  await p.mouse.move(b.x + b.width / 2 + 40, b.y + b.height / 2); await p.waitForTimeout(350); check(/px/.test(await lean()), 'lens: a primary button leans towards the pointer');
  await p.mouse.move(600, 300); await p.waitForTimeout(400); check(await lean() === '', 'lens: and lets go');
  await p.waitForTimeout(3000); n = await idle(); check(n === 0, 'a resting pointer draws nothing', `${n} draw calls in 2 s`);
  await t.close();
}

const PARTS = { layouts, robust, contrast, speed };
for (const part of parts) {
  if (!PARTS[part]) { console.error(`Unknown part "${part}". Use: ${Object.keys(PARTS).join(', ')}`); process.exit(2); }
  console.log(`# ${part}`);
  await PARTS[part]();
}
console.log(`browser check: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
