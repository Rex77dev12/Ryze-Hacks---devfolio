// Guarded coach: decides whether a hint is allowed, builds a request with no
// answer key in it, calls the AI provider if one is configured, checks what
// comes back, and falls back to the built-in coach on any problem.
import { curatedHint } from './curated.js';
import { DIAGNOSES } from '../core/catalog.js';
import { LIMITS, SessionError, current } from '../core/session.js';

export const SOURCES = { AI: 'AI coach', BUILT_IN: 'Built-in hint' };

// Process-wide spend guard for the remote provider (resets daily).
const spend = { day: '', calls: 0 };
function underDailyCap(env) {
  const cap = Number(env.OFFSCRIPT_TUTOR_DAILY_CAP || 200);
  const day = new Date().toISOString().slice(0, 10);
  if (spend.day !== day) {
    spend.day = day;
    spend.calls = 0;
  }
  return spend.calls < cap;
}
export function _resetSpend() {
  spend.day = '';
  spend.calls = 0;
}

const IPV4 = /\b\d{1,3}(?:\.\d{1,3}){3}\b/g;
const LINK = /(https?:|www\.|:\/\/|\[[^\]]*\]\()/i;
const SUSPICIOUS = /(ignore (all|any|previous|the above)|system prompt|developer message|<\/?[a-z][^>]*>|answer key|you are now)/i;
const GIVEAWAY = /\b(the (answer|fix|solution|problem|fault|cause) is|you should (set|change|add|start|restart|update)|change (the|its) (gateway|dns|resolver|port|record) to)\b/i;
const ACTION_VERB = /\b(set|change|add|start|restart|update|point|switch|listen)\b/i;

// Returns null if the output is acceptable, otherwise a short reason.
export function checkOutput(out, ctx) {
  if (!out || typeof out !== 'object') return 'not an object';
  const keys = Object.keys(out).sort().join(',');
  if (keys !== 'hint,nextProbeId,question') return 'unexpected fields';
  const { hint, question, nextProbeId } = out;
  if (typeof hint !== 'string' || typeof question !== 'string' || typeof nextProbeId !== 'string') return 'wrong types';
  if (!hint.trim() || hint.length > 420 || question.length > 220) return 'bad length';
  const text = `${hint} ${question}`;
  if (LINK.test(text)) return 'contains a link';
  if (SUSPICIOUS.test(text)) return 'suspicious content';
  if (GIVEAWAY.test(text)) return 'gives the answer away';
  if (nextProbeId && !ctx.allowedProbeIds.includes(nextProbeId)) return 'unauthorized probe';
  const lower = text.toLowerCase();
  for (const label of ctx.secretLabels) if (lower.includes(label.toLowerCase())) return 'names the answer';
  const ips = text.match(IPV4) || [];
  if (ips.some((ip) => ctx.secretIps.includes(ip)) && ACTION_VERB.test(text)) return 'names the fix';
  return null;
}

function coveredGroups(attempt) {
  const { groups } = attempt.scenario.private.key;
  return groups.map((g) => attempt.receipts.some((r) => g.probes.some(([n, p]) => n === r.nodeId && p === r.probe)));
}

export function buildRequest(attempt, { question = '', preference = 'brief' } = {}) {
  const priv = attempt.scenario.private;
  const pub = attempt.scenario.public;
  const covered = coveredGroups(attempt);
  const idx = covered.indexOf(false);
  const target = priv.key.groups[idx === -1 ? priv.key.groups.length - 1 : idx];
  const tried = new Set(attempt.receipts.map((r) => `${r.nodeId}:${r.probe}`));
  const allowed = target.probes.map(([n, p]) => `${n}:${p}`).filter((id) => !tried.has(id));
  const request = {
    tier: Math.min(3, attempt.hints.length + 1),
    targetedSkill: priv.key.skills[target.id],
    symptoms: pub.symptoms,
    app: pub.app,
    nodes: pub.nodes.map((n) => ({ id: n.id, label: n.label, role: n.role, addresses: n.addresses })),
    observations: attempt.receipts.slice(-12).map((r) => r.observation),
    allowedProbeIds: allowed,
    studentQuestion: String(question).slice(0, 280),
    preference,
  };
  // What the coach must never say. Kept server-side, not sent to any model.
  const validLabels = priv.changes.filter((c) => priv.key.validChanges.includes(c.key)).map((c) => c.label);
  // Also the action part of each valid fix ("Start the grades app") and its
  // target value ("listen on port 443", "198.51.100.68").
  const fragments = validLabels.flatMap((l) => [l.split(' on ')[0], l.includes(' to ') ? l.slice(l.lastIndexOf(' to ') + 4) : '']).filter((f) => f.length >= 8);
  const ctx = {
    allowedProbeIds: allowed,
    secretLabels: [...validLabels, ...fragments, ...priv.key.diagnoses.map((d) => DIAGNOSES.find((x) => x.id === d).label)],
    secretIps: validLabels.flatMap((l) => l.match(IPV4) || []),
  };
  return { request, ctx };
}

export async function requestHint(store, sessionId, { scenarioId, revision, question, preference }, { provider = null, env = process.env } = {}) {
  const s = store.get(sessionId);
  if (!s) throw new SessionError(401, 'no_session', 'Session not found.');
  if (s.phase !== 'practice') throw new SessionError(409, 'invalid_phase', 'The coach is only available in practice.');
  if (revision !== s.revision) throw new SessionError(409, 'stale_revision', 'This page is out of date. Reload to continue.');
  const a = current(s);
  if (!a || a.scenario.public.id !== scenarioId) throw new SessionError(409, 'wrong_scenario', 'That scenario is no longer open.');
  if (a.submitted) throw new SessionError(409, 'already_submitted', 'The coach is closed after you submit.');
  if (a.hints.length >= LIMITS.hintsPerAttempt || s.hintsUsed >= LIMITS.hintsPerSession) throw new SessionError(429, 'hint_limit', 'No hints left.');

  const { request, ctx } = buildRequest(a, { question, preference });
  let out = null;
  let source = SOURCES.BUILT_IN;
  let fallbackReason = provider ? null : 'no AI provider configured';
  if (provider && underDailyCap(env)) {
    spend.calls += 1;
    try {
      const candidate = await provider.hint(request);
      const problem = checkOutput(candidate, ctx);
      if (problem) fallbackReason = problem;
      else {
        out = candidate;
        source = SOURCES.AI;
      }
    } catch (err) {
      fallbackReason = err && err.name === 'APIConnectionTimeoutError' ? 'timeout' : 'provider error';
    }
  } else if (provider) {
    fallbackReason = 'daily AI limit reached';
  }
  if (!out) out = curatedHint(request);

  // The world may have moved on while we waited (submit, advance, reset).
  const after = store.get(sessionId);
  if (after !== s || s.revision !== revision || current(s) !== a || a.submitted || s.phase !== 'practice') {
    throw new SessionError(409, 'stale_revision', 'The scenario changed while the coach was thinking. The hint was discarded.');
  }
  const hint = { hint: out.hint, question: out.question, nextProbeId: out.nextProbeId, source, tier: request.tier, fallbackReason };
  a.hints.push(hint);
  s.hintsUsed += 1;
  s.revision += 1;
  return { hint: { hint: hint.hint, question: hint.question, nextProbeId: hint.nextProbeId, source, tier: hint.tier } };
}
