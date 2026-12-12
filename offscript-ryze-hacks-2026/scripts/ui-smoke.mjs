// UI smoke test: drives the real front end (public/app.js) against the real
// server through a whole session, in a simulated DOM. It needs jsdom, which is
// not a project dependency:  npm install --no-save jsdom  then  npm run ui:smoke
// This checks wiring and flow. It is not a visual, browser or accessibility audit.
import { readFile } from 'node:fs/promises';
import { createApp } from '../src/server/app.js';
import { current } from '../src/core/session.js';

const { JSDOM } = await import('jsdom').catch(() => {
  console.error('jsdom is not installed. Run: npm install --no-save jsdom');
  process.exit(2);
});

const { server, store } = createApp({ env: { NODE_ENV: 'test', OFFSCRIPT_SECRET: 'ui-smoke' } });
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${server.address().port}`;
const html = await readFile(new URL('../public/index.html', import.meta.url), 'utf8');
const dom = new JSDOM(html.replace(/<script[^>]*><\/script>/, ''), { url: base, pretendToBeVisual: true });
const w = dom.window;
let cookie = '';
Object.assign(globalThis, {
  window: w, document: w.document, Node: w.Node, localStorage: w.localStorage, Blob: w.Blob,
  matchMedia: () => ({ matches: false }), CSS: { escape: (s) => String(s) }, print: () => {},
});
const nodeFetch = globalThis.fetch;
globalThis.fetch = async (path, opts = {}) => {
  const r = await nodeFetch(base + path, { ...opts, headers: { ...(opts.headers || {}), ...(cookie ? { cookie } : {}) } });
  const set = r.headers.get('set-cookie');
  if (set) cookie = set.split(';')[0];
  return r;
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const $ = (sel) => w.document.querySelector(sel);
const $$ = (sel) => [...w.document.querySelectorAll(sel)];
const text = () => w.document.getElementById('main').textContent;
async function until(fn, label, ms = 3000) {
  const end = Date.now() + ms;
  while (Date.now() < end) { if (fn()) return; await sleep(20); }
  throw new Error(`timed out waiting for: ${label}`);
}
function check(cond, msg) {
  if (!cond) throw new Error(`FAILED: ${msg}`);
  console.log(`ok - ${msg}`);
}

await import('../public/app.js');
await until(() => text().includes('Try the lab'), 'landing');
check($('h1').textContent.includes('Prove it without one'), 'landing renders');
$$('input[name="family"]').find((i) => i.value === 'gateway').click();
$('form.card button[type="submit"]').click();
await until(() => $('.devices'), 'lab view');
check(text().includes('Coach off'), 'baseline shows coach off');

async function solvePhase(expectHint) {
  const sid = cookie.split('=')[1];
  const s = store.get(sid);
  const a = current(s);
  const priv = a.scenario.private;
  if (expectHint) {
    check(Boolean($('.coach')), 'practice shows the coach panel');
    $('.coach button[type="submit"]').click();
    await until(() => $$('.hint').length === 1, 'hint appears');
    check($('.hint .src').textContent.includes('Built-in hint'), 'hint is labelled with its source');
  } else check(!$('.coach'), 'no coach panel outside practice');
  for (const g of priv.key.groups) {
    const [nodeId, probe] = g.probes[0];
    $(`.devices button[data-id="${nodeId}"]`).click();
    await until(() => $('.probe-bar .btn'), 'probe bar');
    const before = a.receipts.length;
    const label = { config: 'Read configuration', resolve: 'Look up the app name', reach: 'Ping from the student laptop', service: 'Open the app' }[probe];
    $$('.probe-bar .btn').find((b) => b.textContent === label).click();
    await until(() => a.receipts.length === before + 1 && $$('.receipt').length === before + 1, 'receipt');
  }
  for (let i = 0; i < priv.key.groups.length; i += 1) {
    $$('.receipt input[type="checkbox"]').find((b) => !b.checked).click(); // each tick re-renders
    await sleep(5);
  }
  check($('.counter').textContent.startsWith('3 of 6'), 'three observations cited');
  $$('input[name="diag"]').find((i) => i.value === priv.key.diagnoses[0]).click();
  const validId = Object.entries(priv.changeIdToKey).find(([, k]) => k === priv.key.validChanges[0])[0];
  $(`input[type="checkbox"][value="${validId}"]`).click();
  await sleep(10);
  $$('.btn.small').find((b) => b.textContent === 'Preview settings').click();
  await until(() => $('.preview'), 'preview');
  $$('input[name="pred"]').find((i) => i.value === priv.key.prediction).click();
  $('form[aria-labelledby="ans-h"] button[type="submit"]').click();
  await until(() => $('.notice .btn.teal'), 'confirm');
  $('.notice .btn.teal').click();
  await until(() => $('.score .big'), 'result');
  check($('.score .big').textContent === '100', `${a.phase} scored 100 through the UI`);
}

await solvePhase(false);
$('#res-h').parentElement.querySelector('.btn').click();
await until(() => text().includes('Coach on'), 'practice');
await solvePhase(true);
$('#res-h').parentElement.querySelector('.btn.teal').click();
await until(() => text().includes('Your turn — new scenario, same underlying skill'), 'independence switch');
check(true, 'independence switch shown before transfer');
$('.switch .btn').click();
await until(() => $('.devices'), 'transfer lab');
await solvePhase(false);
$('#res-h').parentElement.querySelector('.btn').click();
await until(() => text().includes('T − B'), 'review');
await until(() => $('.dag'), 'skill graph');
check($$('.metric .v').slice(0, 3).every((v) => v.textContent === '100'), 'B, P and T are 100');
check(text().includes('✓ shown on your own'), 'skill statuses shown as text');
check($$('table').length >= 1, 'skill table alternative present');
$$('.btn.danger')[0].click();
await until(() => text().includes('Try the lab'), 'back to landing after delete');
check(store.size() === 0, 'session deleted on the server');
server.close();
console.log('ui smoke: all checks passed');
process.exit(0);
