// HTTP layer: routing, security headers, cookie sessions, CSRF defence,
// strict body validation, rate limits and idempotent mutations.
import http from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { randomBytes } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createStore } from './store.js';
import { SCHEMAS, validate } from './validate.js';
import { createSession, act, submit, advance, view, report, SessionError } from '../core/session.js';
import { requestHint } from '../tutor/tutor.js';
import { FAMILY_ORDER, FAMILIES } from '../core/catalog.js';

const PUBLIC_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../public');
const COOKIE = 'offscript_sid';
const MAX_BODY = 16 * 1024;
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.png': 'image/png', '.txt': 'text/plain; charset=utf-8', '.webmanifest': 'application/manifest+json' };

const CSP = ["default-src 'self'", "script-src 'self'", "style-src 'self'", "img-src 'self' data:", "font-src 'self'", "connect-src 'self'", "object-src 'none'", "base-uri 'none'", "form-action 'self'", "frame-ancestors 'none'"].join('; ');

function rateLimiter({ limit, windowMs, now }) {
  const hits = new Map();
  return (key) => {
    const t = now();
    const e = hits.get(key);
    if (!e || e.reset <= t) {
      hits.set(key, { count: 1, reset: t + windowMs });
      if (hits.size > 10000) hits.delete(hits.keys().next().value);
      return true;
    }
    e.count += 1;
    return e.count <= limit;
  };
}

export function createApp({ env = process.env, provider = null, now = () => Date.now() } = {}) {
  const secret = env.OFFSCRIPT_SECRET || randomBytes(32).toString('hex');
  const https = env.OFFSCRIPT_HTTPS === '1';
  const trustProxy = env.OFFSCRIPT_TRUST_PROXY === '1';
  const store = createStore({ ttlMs: Number(env.OFFSCRIPT_SESSION_TTL_HOURS || 168) * 3600 * 1000, now });
  const perMinute = Number(env.OFFSCRIPT_RATE_PER_MIN || 240);
  const general = rateLimiter({ limit: perMinute, windowMs: 60_000, now });
  // Page files are cheap and one visit loads about a dozen, so they get their own,
  // larger allowance: a class behind one address can open the page together.
  const files = rateLimiter({ limit: perMinute * 10, windowMs: 60_000, now });
  const creates = rateLimiter({ limit: Number(env.OFFSCRIPT_SESSIONS_PER_HOUR || 30), windowMs: 3_600_000, now });

  function headers(res) {
    res.setHeader('Content-Security-Policy', CSP);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=()');
    if (https) res.setHeader('Strict-Transport-Security', 'max-age=31536000');
  }

  function send(res, status, body) {
    res.statusCode = status;
    res.setHeader('Cache-Control', 'no-store');
    if (body === undefined) return res.end();
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.end(JSON.stringify(body));
  }

  const fail = (res, status, code, message) => send(res, status, { error: code, message });

  function clientIp(req) {
    if (trustProxy && req.headers['x-forwarded-for']) return String(req.headers['x-forwarded-for']).split(',')[0].trim();
    return req.socket.remoteAddress || 'unknown';
  }

  function sessionIdFrom(req) {
    const raw = req.headers.cookie || '';
    for (const part of raw.split(';')) {
      const [k, ...v] = part.trim().split('=');
      if (k === COOKIE) {
        const id = v.join('=');
        return /^s_[A-Za-z0-9_-]{24}$/.test(id) ? id : null;
      }
    }
    return null;
  }

  function setCookie(res, id, maxAgeSec) {
    const parts = [`${COOKIE}=${id}`, 'Path=/', 'HttpOnly', 'SameSite=Strict', `Max-Age=${maxAgeSec}`];
    if (https) parts.push('Secure');
    res.setHeader('Set-Cookie', parts.join('; '));
  }

  // CSRF: mutations need our custom header (not sendable cross-site without a
  // CORS preflight we never allow) and, when present, a same-origin Origin.
  function sameOrigin(req) {
    if (req.headers['x-requested-with'] !== 'offscript') return false;
    const origin = req.headers.origin;
    if (!origin) return true;
    const allowed = env.OFFSCRIPT_ORIGIN || `${https ? 'https' : 'http'}://${req.headers.host}`;
    return origin === allowed;
  }

  function readBody(req) {
    return new Promise((resolve, reject) => {
      const type = req.headers['content-type'] || '';
      let size = 0;
      const chunks = [];
      req.on('data', (c) => {
        size += c.length;
        if (size <= MAX_BODY) chunks.push(c); // past the cap, data is read and dropped
      });
      req.on('end', () => {
        if (size > MAX_BODY) return reject(new SessionError(413, 'too_large', 'Request body too large.'));
        const text = Buffer.concat(chunks).toString('utf8');
        if (!text) return resolve({});
        if (!type.startsWith('application/json')) return reject(new SessionError(415, 'bad_type', 'Send JSON.'));
        try {
          resolve(JSON.parse(text));
        } catch {
          reject(new SessionError(400, 'bad_json', 'Malformed JSON.'));
        }
      });
      req.on('error', reject);
    });
  }

  async function body(req, schema) {
    const b = await readBody(req);
    const err = validate(b, SCHEMAS[schema]);
    if (err) throw new SessionError(400, 'invalid_request', err);
    return b;
  }

  function requireSession(req) {
    const id = sessionIdFrom(req);
    const s = id && store.get(id);
    if (!s) throw new SessionError(401, 'no_session', 'No active session. Start the lab first.');
    return s;
  }

  // Runs a mutation once per requestId; a repeat returns the stored reply.
  function once(s, requestId, fn) {
    const prev = store.reply(s.id, requestId);
    if (prev) return prev;
    const value = fn();
    store.remember(s.id, requestId, value);
    return value;
  }

  async function api(req, res, route) {
    const method = req.method;
    const mutating = method !== 'GET' && method !== 'HEAD';
    if (mutating && !sameOrigin(req)) return fail(res, 403, 'csrf', 'Cross-site request refused.');

    if (route === '/api/config' && method === 'GET') {
      return send(res, 200, { coach: provider ? 'ai' : 'built-in', families: FAMILY_ORDER.map((f) => FAMILIES[f]) });
    }
    if (route === '/api/session') {
      if (method === 'POST') {
        if (!creates(clientIp(req))) return fail(res, 429, 'rate_limited', 'Too many new sessions. Try again later.');
        const b = await body(req, 'createSession');
        const old = sessionIdFrom(req);
        if (old) store.delete(old);
        const s = createSession({ family: b.family || 'dns', demo: b.demo === true, secret });
        store.put(s);
        setCookie(res, s.id, Math.floor(store.ttlMs / 1000));
        return send(res, 201, { session: view(s) });
      }
      if (method === 'GET') return send(res, 200, { session: view(requireSession(req)) });
      if (method === 'DELETE') {
        const id = sessionIdFrom(req);
        if (id) store.delete(id);
        setCookie(res, 'deleted', 0);
        return send(res, 204);
      }
      return fail(res, 405, 'method', 'Method not allowed.');
    }
    if (route === '/api/report' && method === 'GET') return send(res, 200, { report: report(requireSession(req)) });

    if (method !== 'POST') return fail(res, 404, 'not_found', 'Not found.');
    if (route === '/api/action') {
      const b = await body(req, 'action');
      const s = requireSession(req);
      const out = once(s, b.requestId, () => ({ ...act(s, b), session: view(s) }));
      return send(res, 200, out);
    }
    if (route === '/api/submit') {
      const b = await body(req, 'submit');
      const s = requireSession(req);
      const out = once(s, b.requestId, () => ({ ...submit(s, b), session: view(s) }));
      return send(res, 200, out);
    }
    if (route === '/api/advance') {
      const b = await body(req, 'advance');
      const s = requireSession(req);
      const out = once(s, b.requestId, () => ({ ...advance(s, b, secret), session: view(s) }));
      return send(res, 200, out);
    }
    if (route === '/api/hint') {
      const b = await body(req, 'hint');
      const s = requireSession(req);
      const prev = store.reply(s.id, b.requestId);
      if (prev) return send(res, 200, prev);
      const out = await requestHint(store, s.id, b, { provider, env });
      const value = { ...out, session: view(s) };
      store.remember(s.id, b.requestId, value);
      return send(res, 200, value);
    }
    return fail(res, 404, 'not_found', 'Not found.');
  }

  async function serveStatic(req, res, route) {
    if (req.method !== 'GET' && req.method !== 'HEAD') return fail(res, 405, 'method', 'Method not allowed.');
    const rel = route === '/' ? 'index.html' : decodeURIComponent(route).replace(/^\/+/, '');
    const file = path.resolve(PUBLIC_DIR, rel);
    if (!file.startsWith(PUBLIC_DIR + path.sep)) return fail(res, 404, 'not_found', 'Not found.');
    try {
      const st = await stat(file);
      if (!st.isFile()) throw new Error('not a file');
      const data = await readFile(file);
      res.statusCode = 200;
      res.setHeader('Content-Type', TYPES[path.extname(file)] || 'application/octet-stream');
      res.setHeader('Cache-Control', 'no-cache');
      res.end(req.method === 'HEAD' ? undefined : data);
    } catch {
      fail(res, 404, 'not_found', 'Not found.');
    }
  }

  const server = http.createServer(async (req, res) => {
    headers(res);
    try {
      const route = new URL(req.url, 'http://local').pathname;
      if (route === '/health') return send(res, 200, { ok: true });
      if (!(route.startsWith('/api/') ? general : files)(clientIp(req))) return fail(res, 429, 'rate_limited', 'Too many requests. Slow down a little.');
      if (route.startsWith('/api/')) return await api(req, res, route);
      return await serveStatic(req, res, route);
    } catch (err) {
      if (err instanceof SessionError) return fail(res, err.status, err.code, err.message);
      if (env.NODE_ENV !== 'test') console.error(err);
      return fail(res, 500, 'server_error', 'Something went wrong on the server.');
    }
  });
  server.requestTimeout = 15_000;
  server.headersTimeout = 10_000;
  return { server, store };
}
