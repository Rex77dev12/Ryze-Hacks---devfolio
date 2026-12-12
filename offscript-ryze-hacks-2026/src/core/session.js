// The learning session state machine:
//   baseline (no coach) -> practice (guarded coach, retries allowed)
//   -> transfer (unseen variant, no coach) -> review (evidence map).
// Pure logic, no HTTP. Every mutation bumps `revision`; callers pass the
// revision they saw, and a stale one is rejected so double clicks and old
// tabs cannot act on a state they never saw.
import { randomBytes } from 'node:crypto';
import { deriveSeed } from './rng.js';
import { generateScenario } from './scenario.js';
import { runProbe } from './probes.js';
import { cloneModel } from './netsim.js';
import { grade } from './scoring.js';
import { metrics } from './metrics.js';
import { SKILLS, SKILL_EDGES, STATUS, skillStatuses, topoOrder } from './skills.js';
import { FAMILY_ORDER } from './catalog.js';

export const ORDER = ['baseline', 'practice', 'transfer', 'review'];
export const LIMITS = { receiptsPerAttempt: 40, practiceRetries: 2, hintsPerAttempt: 3, hintsPerSession: 8 };
const DEMO_SECRET = 'offscript-public-demo-seeds';

export class SessionError extends Error {
  constructor(status, code, message) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

const newId = (prefix, bytes = 9) => `${prefix}_${randomBytes(bytes).toString('base64url')}`;

export function createSession({ family = 'dns', demo = false, secret }) {
  if (!FAMILY_ORDER.includes(family)) throw new SessionError(400, 'bad_family', 'Unknown scenario family.');
  const s = {
    id: newId('s', 18), // 144 random bits; lives only in an HttpOnly cookie
    createdAt: Date.now(),
    family,
    demo: Boolean(demo),
    phase: 'baseline',
    revision: 1,
    attempts: [], // every attempt is kept, including practice retries
    hintsUsed: 0,
    receiptCounter: 0,
  };
  startAttempt(s, 'baseline', secret);
  return s;
}

function seedFor(s, phase, retry, secret) {
  return s.demo ? deriveSeed(DEMO_SECRET, s.family, phase, retry) : deriveSeed(secret, s.id, s.family, phase, retry);
}

function startAttempt(s, phase, secret) {
  const retry = s.attempts.filter((a) => a.phase === phase).length;
  const seed = seedFor(s, phase, retry, secret);
  const sc = generateScenario({ id: newId('sc'), family: s.family, phase, seed });
  s.attempts.push({
    scenario: sc,
    phase,
    retry,
    receipts: [],
    hints: [],
    submitted: false,
    result: null,
    startedAt: Date.now(),
  });
}

export function current(s) {
  if (s.phase === 'review') return null;
  return s.attempts[s.attempts.length - 1];
}

function checkRevision(s, revision) {
  if (revision !== s.revision) throw new SessionError(409, 'stale_revision', 'This page is out of date. Reload to continue.');
}

function bump(s) {
  s.revision += 1;
}

function requireAttempt(s, scenarioId) {
  const a = current(s);
  if (!a) throw new SessionError(409, 'invalid_phase', 'The session is in review; there is no open scenario.');
  if (a.scenario.public.id !== scenarioId) throw new SessionError(409, 'wrong_scenario', 'That scenario is no longer open.');
  return a;
}

// --- actions -------------------------------------------------------------

export function act(s, { scenarioId, revision, action }) {
  checkRevision(s, revision);
  const a = requireAttempt(s, scenarioId);
  if (a.submitted) throw new SessionError(409, 'already_submitted', 'This scenario was already submitted.');
  if (action.type === 'probe') {
    const node = a.scenario.public.nodes.find((n) => n.id === action.nodeId);
    if (!node || !node.probes.some((p) => p.id === action.probe)) throw new SessionError(400, 'bad_probe', 'That check is not available on that device.');
    if (a.receipts.length >= LIMITS.receiptsPerAttempt) throw new SessionError(429, 'too_many_checks', 'Check limit reached for this scenario.');
    const r = runProbe(a.scenario.private.model, action.nodeId, action.probe);
    s.receiptCounter += 1;
    const receipt = { id: `r${s.receiptCounter}`, nodeId: action.nodeId, probe: action.probe, observation: r.observation, hops: r.hops, ok: Boolean(r.ok) };
    a.receipts.push(receipt);
    bump(s);
    return { receipt };
  }
  if (action.type === 'preview') {
    // Shows what a change would edit in the configuration. It never runs the
    // goal check, so previewing tells you nothing about whether it works.
    const key = a.scenario.private.changeIdToKey[action.changeId];
    if (!key) throw new SessionError(400, 'bad_change', 'Unknown change.');
    const before = a.scenario.private.model;
    const after = cloneModel(before);
    a.scenario.private.changes.find((c) => c.key === key).apply(after);
    const lines = diffConfig(before, after);
    const note = lines.length ? 'These settings would change.' : 'This change restarts or re-applies something but edits no saved setting.';
    return { preview: { changeId: action.changeId, lines, note } };
  }
  throw new SessionError(400, 'bad_action', 'Unknown action.');
}

function diffConfig(before, after) {
  const lines = [];
  for (const id of Object.keys(before.hosts)) {
    const b = before.hosts[id];
    const x = after.hosts[id];
    const fields = [
      ['default gateway', b.gateway, x.gateway],
      ['DNS resolver', b.dns, x.dns],
      ['extra routes', JSON.stringify(b.routes), JSON.stringify(x.routes)],
      ['DNS records', JSON.stringify(b.dnsServer && b.dnsServer.records), JSON.stringify(x.dnsServer && x.dnsServer.records)],
      ['apps', JSON.stringify(b.services), JSON.stringify(x.services)],
    ];
    for (const [name, v1, v2] of fields) {
      if (v1 !== v2) lines.push({ node: b.label, field: name, before: pretty(name, v1), after: pretty(name, v2) });
    }
  }
  return lines;
}

function pretty(field, v) {
  if (v == null || v === 'null') return 'not set';
  if (field === 'extra routes') {
    const r = JSON.parse(v);
    return r.length ? r.map((x) => `${x.net}/${x.prefix} via ${x.via}`).join('; ') : 'none';
  }
  if (field === 'DNS records') return Object.entries(JSON.parse(v) || {}).map(([n, ip]) => `${n} → ${ip}`).join('; ') || 'none';
  if (field === 'apps') return JSON.parse(v).map((x) => `${x.name} ${x.running ? 'running' : 'stopped'} on ${x.listenPort}`).join('; ');
  return String(v);
}

export function submit(s, { scenarioId, revision, answer }) {
  checkRevision(s, revision);
  const a = requireAttempt(s, scenarioId);
  if (a.submitted) throw new SessionError(409, 'already_submitted', 'This scenario was already submitted.');
  const pub = a.scenario.public;
  if (answer.diagnosisId && !pub.diagnosisOptions.some((d) => d.id === answer.diagnosisId)) throw new SessionError(400, 'bad_diagnosis', 'Unknown diagnosis.');
  if (answer.predictionId && !pub.predictionOptions.some((d) => d.id === answer.predictionId)) throw new SessionError(400, 'bad_prediction', 'Unknown prediction.');
  if ((answer.changeIds || []).some((c) => !pub.changeOptions.some((o) => o.id === c))) throw new SessionError(400, 'bad_change', 'Unknown change.');
  if ((answer.changeIds || []).length > pub.maxChanges) throw new SessionError(400, 'too_many_changes', `Choose at most ${pub.maxChanges} changes.`);
  if ((answer.evidence || []).length > pub.maxEvidence) throw new SessionError(400, 'too_much_evidence', `Cite at most ${pub.maxEvidence} observations.`);
  a.result = grade(a.scenario.private, a.receipts, answer);
  a.answer = { ...answer };
  a.submitted = true;
  a.submittedAt = Date.now();
  bump(s);
  return { result: a.result };
}

export function advance(s, { revision, to }, secret) {
  checkRevision(s, revision);
  const a = current(s);
  if (!a) throw new SessionError(409, 'invalid_phase', 'The session is already in review.');
  if (!a.submitted) throw new SessionError(409, 'not_submitted', 'Submit this scenario first.');
  if (to === 'retry') {
    if (s.phase !== 'practice') throw new SessionError(409, 'invalid_phase', 'Retries are only for practice.');
    const retries = s.attempts.filter((x) => x.phase === 'practice').length - 1;
    if (retries >= LIMITS.practiceRetries) throw new SessionError(429, 'retry_limit', 'No more practice retries in this session.');
    startAttempt(s, 'practice', secret);
  } else {
    const next = ORDER[ORDER.indexOf(s.phase) + 1];
    if (to !== next) throw new SessionError(409, 'invalid_phase', `The next step is ${next}.`);
    s.phase = next;
    if (next !== 'review') startAttempt(s, next, secret);
  }
  bump(s);
  return {};
}

// Public, safe view of the session for the browser.
export function view(s) {
  const a = current(s);
  return {
    family: s.family,
    demo: s.demo,
    phase: s.phase,
    revision: s.revision,
    coachAvailable: s.phase === 'practice' && a && !a.submitted,
    hintsLeft: s.phase === 'practice' && a ? Math.max(0, Math.min(LIMITS.hintsPerSession - s.hintsUsed, LIMITS.hintsPerAttempt - a.hints.length)) : 0,
    retriesLeft: s.phase === 'practice' ? Math.max(0, LIMITS.practiceRetries - (s.attempts.filter((x) => x.phase === 'practice').length - 1)) : 0,
    scenario: a ? a.scenario.public : null,
    receipts: a ? a.receipts : [],
    hints: a ? a.hints.map(publicHint) : [],
    submitted: a ? a.submitted : false,
    result: a && a.submitted ? a.result : null,
    history: s.attempts.filter((x) => x.submitted).map((x) => ({ phase: x.phase, retry: x.retry, title: x.scenario.public.title, total: x.result.total })),
  };
}

const publicHint = (h) => ({ hint: h.hint, question: h.question, nextProbeId: h.nextProbeId, source: h.source, tier: h.tier });

export function report(s) {
  const done = s.attempts.filter((x) => x.submitted);
  const last = (phase) => [...done].reverse().find((x) => x.phase === phase) || null;
  const B = last('baseline');
  const P = last('practice');
  const T = last('transfer');
  const m = metrics({ baseline: B ? B.result.total : null, practice: P ? P.result.total : null, transfer: T ? T.result.total : null });
  const transferSkills = skillStatuses(T && T.result);
  return {
    family: s.family,
    demo: s.demo,
    complete: s.phase === 'review',
    revisit: revisitFirst(transferSkills),
    metrics: m,
    skillGraph: { skills: SKILLS, edges: SKILL_EDGES },
    // Independence is judged on transfer alone: no coach, unseen variant.
    skillsTransfer: transferSkills,
    skillsBaseline: skillStatuses(B && B.result),
    attempts: done.map((x) => ({
      phase: x.phase,
      retry: x.retry,
      label: x.phase === 'practice' && x.retry > 0 ? `Practice retry ${x.retry} (a new practice variant, not an unseen test)` : x.phase,
      title: x.scenario.public.title,
      coachHintsUsed: x.hints.length,
      checksRun: x.receipts.length,
      total: x.result.total,
      parts: x.result.parts,
      reasons: x.result.reasons,
    })),
  };
}

// The earliest skill (in prerequisite order) that needs practice, so the
// learner repairs the foundation before the skill built on it.
export function revisitFirst(statuses) {
  const id = topoOrder().find((k) => statuses[k] === STATUS.NEEDS_PRACTICE);
  if (!id) return null;
  const skill = SKILLS.find((x) => x.id === id);
  const builds = SKILL_EDGES.filter(([a]) => a === id).map(([, b]) => SKILLS.find((x) => x.id === b).label);
  return { id, label: skill.label, unlocks: builds };
}
