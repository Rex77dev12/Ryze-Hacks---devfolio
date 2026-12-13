import test from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../src/server/app.js';
import { idealPlay } from './helpers.js';

async function boot(env = {}) {
  const { server, store } = createApp({ env: { NODE_ENV: 'test', OFFSCRIPT_SECRET: 'x', ...env } });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}`;
  return { server, store, base };
}

let n = 0;
const rid = () => `req_${Date.now()}_${(n += 1)}`;

function client(base) {
  let cookie = '';
  return {
    async call(method, path, body, headers = {}) {
      const res = await fetch(base + path, {
        method,
        headers: { 'content-type': 'application/json', 'x-requested-with': 'offscript', ...(cookie ? { cookie } : {}), ...headers },
        body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body),
      });
      const set = res.headers.get('set-cookie');
      if (set) cookie = set.split(';')[0];
      const text = await res.text();
      return { status: res.status, body: text ? JSON.parse(text) : null, headers: res.headers };
    },
    get cookie() { return cookie; },
  };
}

test('full flow over HTTP: baseline -> practice (hint) -> transfer -> review', async (t) => {
  const { server, store, base } = await boot();
  t.after(() => server.close());
  const c = client(base);
  let r = await c.call('POST', '/api/session', { family: 'dns' });
  assert.equal(r.status, 201);
  assert.match(r.headers.get('set-cookie'), /HttpOnly; SameSite=Strict/);
  assert.ok(r.headers.get('content-security-policy').includes("default-src 'self'"));
  let s = r.body.session;
  const sid = c.cookie.split('=')[1];
  for (const phase of ['baseline', 'practice', 'transfer']) {
    assert.equal(s.phase, phase);
    const server = store.get(sid);
    const ideal = idealPlay(server);
    if (phase === 'practice') {
      r = await c.call('POST', '/api/hint', { scenarioId: s.scenario.id, revision: s.revision, requestId: rid() });
      assert.equal(r.status, 200);
      assert.equal(r.body.hint.source, 'Built-in hint');
      s = r.body.session;
    } else {
      r = await c.call('POST', '/api/hint', { scenarioId: s.scenario.id, revision: s.revision, requestId: rid() });
      assert.equal(r.status, 409);
    }
    for (const [nodeId, probe] of ideal.probes) {
      r = await c.call('POST', '/api/action', { scenarioId: s.scenario.id, revision: s.revision, requestId: rid(), action: { type: 'probe', nodeId, probe } });
      assert.equal(r.status, 200, JSON.stringify(r.body));
      s = r.body.session;
    }
    r = await c.call('POST', '/api/submit', { scenarioId: s.scenario.id, revision: s.revision, requestId: rid(), answer: ideal.answer(s.receipts) });
    assert.equal(r.status, 200);
    assert.equal(r.body.result.total, 100);
    s = r.body.session;
    r = await c.call('POST', '/api/advance', { revision: s.revision, requestId: rid(), to: phase === 'baseline' ? 'practice' : phase === 'practice' ? 'transfer' : 'review' });
    assert.equal(r.status, 200);
    s = r.body.session;
  }
  assert.equal(s.phase, 'review');
  r = await c.call('GET', '/api/report');
  assert.equal(r.body.report.metrics.transferMinusBaseline, 0);
  assert.equal(r.body.report.complete, true);
});

test('missing session 401, wrong phase 409, malformed 400, unknown fields 400, CSRF 403', async (t) => {
  const { server, base } = await boot();
  t.after(() => server.close());
  const c = client(base);
  assert.equal((await c.call('GET', '/api/session')).status, 401);
  const s = (await c.call('POST', '/api/session', {})).body.session;
  assert.equal((await c.call('POST', '/api/action', '{bad json')).status, 400);
  assert.equal((await c.call('POST', '/api/action', { scenarioId: s.scenario.id, revision: s.revision, requestId: rid(), action: { type: 'probe', nodeId: 'laptop', probe: 'config' }, admin: true })).status, 400);
  assert.equal((await c.call('POST', '/api/action', { scenarioId: s.scenario.id, revision: s.revision, requestId: rid(), action: { type: 'probe', nodeId: 'laptop', probe: 'config', answer: 1 } })).status, 400);
  assert.equal((await c.call('POST', '/api/advance', { revision: s.revision, requestId: rid(), to: 'practice' })).status, 409);
  assert.equal((await c.call('POST', '/api/action', { scenarioId: s.scenario.id, revision: s.revision + 5, requestId: rid(), action: { type: 'probe', nodeId: 'laptop', probe: 'config' } })).status, 409);
  assert.equal((await c.call('POST', '/api/action', { scenarioId: s.scenario.id, revision: s.revision, requestId: rid(), action: { type: 'probe', nodeId: 'laptop', probe: 'config' } }, { 'x-requested-with': '' })).status, 403);
  assert.equal((await c.call('POST', '/api/action', { scenarioId: s.scenario.id, revision: s.revision, requestId: rid(), action: { type: 'probe', nodeId: 'laptop', probe: 'config' } }, { origin: 'https://evil.test' })).status, 403);
  assert.equal((await c.call('POST', '/api/action', 'x'.repeat(20000))).status, 413);
});

test('requestId makes a repeated click idempotent', async (t) => {
  const { server, base } = await boot();
  t.after(() => server.close());
  const c = client(base);
  const s = (await c.call('POST', '/api/session', {})).body.session;
  const body = { scenarioId: s.scenario.id, revision: s.revision, requestId: 'same-request-1', action: { type: 'probe', nodeId: 'laptop', probe: 'config' } };
  const a = await c.call('POST', '/api/action', body);
  const b = await c.call('POST', '/api/action', body);
  assert.equal(a.status, 200);
  assert.equal(b.status, 200);
  assert.deepEqual(a.body.receipt, b.body.receipt);
  assert.equal(b.body.session.receipts.length, 1);
});

test('sessions are isolated and deletion removes them', async (t) => {
  const { server, base } = await boot();
  t.after(() => server.close());
  const one = client(base);
  const two = client(base);
  const s1 = (await one.call('POST', '/api/session', { family: 'dns' })).body.session;
  await two.call('POST', '/api/session', { family: 'service' });
  // two cannot act on one's scenario
  const r = await two.call('POST', '/api/action', { scenarioId: s1.scenario.id, revision: 1, requestId: rid(), action: { type: 'probe', nodeId: 'laptop', probe: 'config' } });
  assert.equal(r.status, 409);
  assert.equal((await one.call('DELETE', '/api/session')).status, 204);
  assert.equal((await one.call('GET', '/api/session')).status, 401);
  assert.equal((await two.call('GET', '/api/session')).status, 200);
});

test('page files and API calls have separate limits', async (t) => {
  const { server, base } = await boot({ OFFSCRIPT_RATE_PER_MIN: '2' });
  t.after(() => server.close());
  const page = async () => (await fetch(`${base}/styles.css`)).status;
  for (let i = 0; i < 20; i += 1) assert.equal(await page(), 200);
  assert.equal(await page(), 429); // ten times the API allowance, then refused
  assert.equal((await fetch(`${base}/api/config`)).status, 200); // the API allowance is untouched
  assert.equal((await fetch(`${base}/api/config`)).status, 200);
  assert.equal((await fetch(`${base}/api/config`)).status, 429);
});

test('rate limits answer 429', async (t) => {
  const { server, base } = await boot({ OFFSCRIPT_SESSIONS_PER_HOUR: '2' });
  t.after(() => server.close());
  const c = client(base);
  assert.equal((await c.call('POST', '/api/session', {})).status, 201);
  assert.equal((await c.call('POST', '/api/session', {})).status, 201);
  assert.equal((await c.call('POST', '/api/session', {})).status, 429);
});

test('static files are served and path traversal is refused', async (t) => {
  const { server, base } = await boot();
  t.after(() => server.close());
  const ok = await fetch(`${base}/`);
  assert.equal(ok.status, 200);
  assert.match(ok.headers.get('content-type'), /text\/html/);
  for (const p of ['/../package.json', '/%2e%2e/package.json', '/..%2fsrc%2fserver%2fapp.js']) {
    const r = await fetch(base + p);
    assert.equal(r.status, 404, p);
  }
  assert.equal((await fetch(`${base}/health`)).status, 200);
});
