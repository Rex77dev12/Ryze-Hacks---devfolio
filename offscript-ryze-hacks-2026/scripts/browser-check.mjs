// Browser check: drives the real front end in headless Chrome against the real
// server, through a whole session, and saves screenshots. It reports console
// errors, whether the 3D view drew (or fell back to the flat diagram), a
// keyboard check and a reduced-motion run.
// It needs two packages that are not project dependencies:
//   npm install --no-save puppeteer-core @sparticuz/chromium
//   npm run browser:check -- [output folder]      (default: /tmp/offscript-shots)
// Headless Chrome uses a software GPU, so this is evidence that the page works
// in Chrome, not a test on real phones, other browsers or with a screen reader.
import { mkdir } from 'node:fs/promises';
import { createApp } from '../src/server/app.js';
import { current } from '../src/core/session.js';

const load = (name) => import(name).catch(() => {
  console.error('Missing packages. Run: npm install --no-save puppeteer-core @sparticuz/chromium');
  process.exit(2);
});
const chromium = (await load('@sparticuz/chromium')).default;
const puppeteer = (await load('puppeteer-core')).default;

const out = process.argv[2] || '/tmp/offscript-shots';
await mkdir(out, { recursive: true });
const { server, store } = createApp({ env: { NODE_ENV: 'test', OFFSCRIPT_SECRET: 'browser-check' } });
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${server.address().port}`;
const browser = await puppeteer.launch({ executablePath: await chromium.executablePath(), args: chromium.args, headless: true });
const results = [];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
function check(cond, msg) {
  results.push({ ok: !!cond, msg });
  console.log(`${cond ? 'ok' : 'FAIL'} - ${msg}`);
}

async function session(page) {
  const c = (await page.cookies()).find((x) => /^s_/.test(x.value));
  return current(store.get(c.value));
}
async function clickText(page, sel, text) {
  const ok = await page.evaluate((s, t) => {
    const b = [...document.querySelectorAll(s)].find((x) => x.textContent.trim() === t);
    if (b) b.click();
    return !!b;
  }, sel, text);
  if (!ok) throw new Error(`no ${sel} with text ${text}`);
}
const LABEL = { config: 'Read configuration', resolve: 'Look up the app name', reach: 'Ping from the student laptop', service: 'Open the app' };

async function solve(page, shotName, { hint = false } = {}) {
  const a = await session(page);
  const priv = a.scenario.private;
  if (hint) {
    await page.click('.coach button[type="submit"]');
    await page.waitForSelector('.hint');
  }
  for (const g of priv.key.groups) {
    const [nodeId, probe] = g.probes[0];
    await page.click(`.devices button[data-id="${nodeId}"]`);
    await page.waitForSelector('.probe-bar .btn');
    const before = a.receipts.length;
    await clickText(page, '.probe-bar .btn', LABEL[probe]);
    await page.waitForFunction((n) => document.querySelectorAll('.receipt').length === n, {}, before + 1);
  }
  await page.evaluate(() => window.scrollTo(0, 0));
  await sleep(1600); // let the last check's path finish drawing
  if (shotName) await page.screenshot({ path: `${out}/${shotName}` });
  for (let i = 0; i < priv.key.groups.length; i += 1) {
    await page.evaluate(() => [...document.querySelectorAll('.receipt input[type="checkbox"]')].find((b) => !b.checked).click());
    await sleep(30);
  }
  await page.click(`input[name="diag"][value="${priv.key.diagnoses[0]}"]`);
  const validId = Object.entries(priv.changeIdToKey).find(([, k]) => k === priv.key.validChanges[0])[0];
  await page.click(`input[type="checkbox"][value="${validId}"]`);
  await page.click(`input[name="pred"][value="${priv.key.prediction}"]`);
  await page.click('form[aria-labelledby="ans-h"] button[type="submit"]');
  await page.waitForSelector('.notice .btn.teal');
  await page.click('.notice .btn.teal');
  await page.waitForSelector('.score .big');
  return page.$eval('.score .big', (e) => e.textContent);
}

async function fullRun({ width, height, reduce, tag, shots }) {
  const page = await browser.newPage();
  const cdp = await page.createCDPSession();
  await cdp.send('Network.clearBrowserCookies'); // a fresh session for each run
  const errors = [];
  // The first GET /api/session answers 401 when there is no session yet; the app expects that.
  page.on('console', (m) => { if (m.type() === 'error' && !/status of 401/.test(m.text())) errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.setViewport({ width, height, deviceScaleFactor: 1 });
  if (reduce) await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
  await page.goto(base, { waitUntil: 'networkidle0' });
  await page.waitForSelector('form.card button[type="submit"]');
  if (shots) await page.screenshot({ path: `${out}/${tag}-1-landing.png`, fullPage: true });
  await page.click('input[name="family"][value="dns"]');
  await page.click('.demo-cta');
  await page.waitForSelector('.devices');
  const has3d = await page.$('.scene-canvas');
  check(true, `${tag}: lab opened; network view is ${has3d ? '3D' : 'the flat diagram'}`);
  if (!reduce && width > 900) {
    // keyboard: Tab into the device list and choose a device with Enter
    const firstId = await page.$eval('.devices button', (b) => b.dataset.id);
    const secondId = await page.$$eval('.devices button', (bs) => bs[1].dataset.id);
    await page.focus(`.devices button[data-id="${firstId}"]`);
    await page.keyboard.press('Tab');
    await page.keyboard.press('Enter');
    await sleep(100);
    const pressed = await page.$eval(`.devices button[data-id="${secondId}"]`, (b) => b.getAttribute('aria-pressed'));
    const focused = await page.evaluate(() => document.activeElement && document.activeElement.dataset.id);
    check(pressed === 'true' && focused === secondId, `${tag}: keyboard selects a device and keeps focus on it`);
  }
  const b = await solve(page, shots ? `${tag}-2-baseline-lab.png` : null);
  if (shots) await page.screenshot({ path: `${out}/${tag}-3-baseline-result.png` });
  check(b === '100', `${tag}: baseline scored ${b}`);
  await page.click('#res-h ~ .row .btn');
  await page.waitForSelector('.coach');
  const p = await solve(page, shots ? `${tag}-4-practice-lab.png` : null, { hint: true });
  check(p === '100', `${tag}: practice scored ${p}`);
  await page.click('#res-h ~ .row .btn.teal');
  await page.waitForSelector('.switch');
  await sleep(reduce ? 200 : 3200);
  if (shots) await page.screenshot({ path: `${out}/${tag}-5-switch.png` });
  check(await page.$eval('.switch', (e) => e.classList.contains('off')), `${tag}: switch shows the coach as off`);
  await page.click('.switch .btn');
  await page.waitForSelector('.devices');
  const t = await solve(page, null);
  check(t === '100', `${tag}: transfer scored ${t}`);
  await page.click('#res-h ~ .row .btn');
  await page.waitForSelector('.dag');
  await sleep(300);
  if (shots) await page.screenshot({ path: `${out}/${tag}-6-review.png`, fullPage: true });
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
  check(!overflow, `${tag}: no sideways scrolling on the review page`);
  check(errors.length === 0, `${tag}: no console errors${errors.length ? `: ${errors.slice(0, 3).join(' | ')}` : ''}`);
  await page.close();
}

try {
  await fullRun({ width: 1440, height: 900, tag: 'desktop', shots: true });
  await fullRun({ width: 390, height: 844, tag: 'mobile', shots: true });
  await fullRun({ width: 1280, height: 800, tag: 'reduced-motion', reduce: true, shots: false });
} catch (e) {
  check(false, `run stopped: ${e.message}`);
}
await browser.close();
server.close();
const failed = results.filter((r) => !r.ok).length;
console.log(`browser check: ${results.length - failed} of ${results.length} ok. Screenshots in ${out}`);
process.exit(failed ? 1 : 0);
