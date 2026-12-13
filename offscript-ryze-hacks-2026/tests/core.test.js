import test from 'node:test';
import assert from 'node:assert/strict';
import { createSession, act, submit, advance, view, report, current } from '../src/core/session.js';
import { generateScenario } from '../src/core/scenario.js';
import { grade } from '../src/core/scoring.js';
import { metrics, formatSigned } from '../src/core/metrics.js';
import { topoOrder, SKILLS, SKILL_EDGES } from '../src/core/skills.js';
import { FAMILY_ORDER, PHASES } from '../src/core/catalog.js';
import { idealPlay, wrongAnswer } from './helpers.js';

const SECRET = 'test-secret';

function play(s, perfect = true) {
  const a = current(s);
  const sid = a.scenario.public.id;
  if (!perfect) return submit(s, { scenarioId: sid, revision: s.revision, answer: wrongAnswer(s) });
  const ideal = idealPlay(s);
  for (const [nodeId, probe] of ideal.probes) act(s, { scenarioId: sid, revision: s.revision, action: { type: 'probe', nodeId, probe } });
  return submit(s, { scenarioId: sid, revision: s.revision, answer: ideal.answer(a.receipts) });
}

test('public scenario never contains the answer key, model internals or change keys', () => {
  for (const family of FAMILY_ORDER) {
    for (const phase of PHASES) {
      for (let seed = 1; seed < 40; seed += 1) {
        const sc = generateScenario({ id: 'sc_abcdefghijkl', family, phase, seed: seed * 2654435761 >>> 0 });
        const text = JSON.stringify(sc.public);
        for (const banned of ['"validChanges":', '"diagnoses":', '"key":', '"groups":', '"dnsServer":', '"gateway":', '"records":', '"listenPort":', '"running":', '"variantId":', '"seed":', '"model":']) {
          assert.ok(!text.includes(banned), `${family}/${phase} leaks ${banned}`);
        }
        for (const c of sc.private.changes) assert.ok(!text.includes(`"${c.key}"`), `change key ${c.key} leaked`);
        assert.ok(sc.public.changeOptions.every((o) => /^c\d+$/.test(o.id)));
      }
    }
  }
});

test('change option order does not reveal the valid change', () => {
  const positions = new Set();
  for (let seed = 1; seed < 60; seed += 1) {
    const sc = generateScenario({ id: 'sc_abcdefghijkl', family: 'dns', phase: 'baseline', seed });
    const validId = Object.entries(sc.private.changeIdToKey).find(([, k]) => sc.private.key.validChanges.includes(k))[0];
    positions.add(validId);
  }
  assert.ok(positions.size >= 3);
});

test('a perfect answer scores 100; a wrong answer scores 0 with reasons', () => {
  for (const family of FAMILY_ORDER) {
    const s = createSession({ family, secret: SECRET });
    const { result } = play(s, true);
    assert.equal(result.total, 100, JSON.stringify(result.reasons));
    assert.equal(result.fixedInSimulator, true);
    const s2 = createSession({ family, secret: SECRET });
    const r2 = play(s2, false).result;
    assert.equal(r2.total, 0);
    assert.equal(r2.parts.evidence, null, 'not attempted stays null');
    assert.ok(r2.reasons.length >= 4);
  }
});

test('evidence: duplicates count once, foreign receipts are ignored, one receipt supports one group', () => {
  const s = createSession({ family: 'dns', secret: SECRET });
  const a = current(s);
  const priv = a.scenario.private;
  const sid = a.scenario.public.id;
  const [n, p] = priv.key.groups[0].probes[0];
  act(s, { scenarioId: sid, revision: s.revision, action: { type: 'probe', nodeId: n, probe: p } });
  const r = a.receipts[0];
  const res = grade(priv, a.receipts, { diagnosisId: null, evidence: [r.id, r.id, r.id, 'r999'], changeIds: [], predictionId: null });
  assert.equal(res.parts.evidence, 10);
  assert.ok(res.reasons.some((x) => /counted once/.test(x.text)));
  assert.ok(res.reasons.some((x) => /not from this scenario/.test(x.text)));
  assert.equal(res.parts.diagnosis, null);
  assert.equal(res.parts.correction, null);
});

test('fix scoring: needed change 25, needed plus harmless extra 15, needed plus harmful extra 0', () => {
  const s = createSession({ family: 'dns', secret: SECRET });
  const priv = current(s).scenario.private;
  const idOf = (key) => Object.entries(priv.changeIdToKey).find(([, k]) => k === key)[0];
  const valid = idOf(priv.key.validChanges[0]);
  const g = (changeIds) => grade(priv, [], { diagnosisId: null, evidence: [], changeIds, predictionId: null }).parts.correction;
  assert.equal(g([valid]), 25);
  assert.equal(g([valid, idOf('restart-app')]), 15); // the app was already running
  assert.equal(g([valid, idOf('gw-to-ns')]), 0); // breaks the route to the server
});

test('state machine: order, guards, revisions and no change after submit', () => {
  const s = createSession({ family: 'gateway', secret: SECRET });
  const sid = current(s).scenario.public.id;
  assert.throws(() => advance(s, { revision: s.revision, to: 'practice' }, SECRET), /Submit this scenario first/);
  assert.throws(() => act(s, { scenarioId: sid, revision: s.revision - 1, action: { type: 'probe', nodeId: 'laptop', probe: 'config' } }), (e) => e.status === 409);
  assert.throws(() => act(s, { scenarioId: sid, revision: s.revision, action: { type: 'probe', nodeId: 'laptop', probe: 'reach' } }), (e) => e.status === 400);
  play(s, true);
  assert.throws(() => submit(s, { scenarioId: sid, revision: s.revision, answer: {} }), (e) => e.code === 'already_submitted');
  assert.throws(() => act(s, { scenarioId: sid, revision: s.revision, action: { type: 'probe', nodeId: 'laptop', probe: 'config' } }), (e) => e.code === 'already_submitted');
  assert.throws(() => advance(s, { revision: s.revision, to: 'transfer' }, SECRET), (e) => e.status === 409);
  assert.throws(() => advance(s, { revision: s.revision, to: 'retry' }, SECRET), (e) => e.status === 409);
  advance(s, { revision: s.revision, to: 'practice' }, SECRET);
  assert.equal(s.phase, 'practice');
  assert.equal(view(s).coachAvailable, true);
  play(s, false);
  advance(s, { revision: s.revision, to: 'retry' }, SECRET);
  assert.equal(current(s).retry, 1);
  assert.notEqual(current(s).scenario.public.id, sid);
  play(s, true);
  advance(s, { revision: s.revision, to: 'transfer' }, SECRET);
  assert.equal(view(s).coachAvailable, false);
  play(s, true);
  advance(s, { revision: s.revision, to: 'review' }, SECRET);
  assert.equal(current(s), null);
  const rep = report(s);
  assert.equal(rep.complete, true);
  assert.equal(rep.metrics.B, 100);
  assert.equal(rep.metrics.P, 100, 'latest practice attempt is used');
  assert.equal(rep.metrics.T, 100);
  assert.equal(rep.attempts.length, 4);
  assert.match(rep.attempts[2].label, /retry 1/);
  assert.equal(rep.skillsTransfer['gateway-routing'], 'demonstrated in this attempt');
  assert.equal(rep.skillsTransfer['dns-diagnosis'], 'not tested');
});

test('baseline, practice and transfer are different variants on different networks', () => {
  for (const family of FAMILY_ORDER) {
    const s = createSession({ family, secret: SECRET });
    const seen = [];
    for (const phase of ['baseline', 'practice', 'transfer']) {
      const a = current(s);
      seen.push(a.scenario.private.variantId);
      play(s, true);
      advance(s, { revision: s.revision, to: phase === 'baseline' ? 'practice' : phase === 'practice' ? 'transfer' : 'review' }, SECRET);
    }
    assert.equal(new Set(seen).size, 3, `${family}: ${seen}`);
  }
});

test('demo sessions are reproducible; normal sessions differ', () => {
  const a = createSession({ family: 'dns', demo: true, secret: 'x' });
  const b = createSession({ family: 'dns', demo: true, secret: 'y' });
  assert.equal(current(a).scenario.public.title, current(b).scenario.public.title);
  assert.deepEqual(current(a).scenario.private.model, current(b).scenario.private.model);
  const titles = new Set(Array.from({ length: 12 }, () => JSON.stringify(current(createSession({ family: 'dns', secret: SECRET })).scenario.private.model)));
  assert.ok(titles.size > 6);
});

test('preview shows config differences without grading', () => {
  const s = createSession({ family: 'dns', secret: SECRET });
  const a = current(s);
  const rev = s.revision;
  for (const o of a.scenario.public.changeOptions) {
    const out = act(s, { scenarioId: a.scenario.public.id, revision: s.revision, action: { type: 'preview', changeId: o.id } });
    assert.ok(Array.isArray(out.preview.lines));
    assert.ok(!JSON.stringify(out).match(/fixed|correct|goal|works/i));
  }
  assert.equal(s.revision, rev, 'preview does not change state');
});

test('metrics keep nulls and negative differences', () => {
  const m = metrics({ baseline: 70, practice: 90, transfer: 55 });
  assert.equal(m.transferMinusBaseline, -15);
  assert.equal(m.practiceMinusTransfer, 35);
  const n = metrics({ baseline: 40 });
  assert.equal(n.transferMinusBaseline, null);
  assert.equal(formatSigned(null), 'not yet measured');
  assert.equal(formatSigned(-15), '-15');
  assert.equal(formatSigned(0), '0');
  assert.equal(formatSigned(12), '+12');
});

test('skill graph is acyclic and cycles are rejected', () => {
  assert.equal(topoOrder().length, SKILLS.length);
  assert.throws(() => topoOrder(SKILLS, [...SKILL_EDGES, ['evidence-based-troubleshooting', 'local-vs-remote']]), /cycle/);
  assert.throws(() => topoOrder(SKILLS, [['nope', 'local-vs-remote']]), /unknown/);
});

test('evidence map points at the earliest skill that needs practice', async () => {
  const { revisitFirst } = await import('../src/core/session.js');
  assert.equal(revisitFirst({}), null);
  const r = revisitFirst({ 'address-vs-name': 'needs practice', 'dns-diagnosis': 'needs practice', 'evidence-based-troubleshooting': 'needs practice' });
  assert.equal(r.id, 'address-vs-name');
  assert.deepEqual(r.unlocks, ['Diagnose name resolution']);
  const s = createSession({ family: 'dns', secret: SECRET });
  for (const to of ['practice', 'transfer', 'review']) { play(s, false); advance(s, { revision: s.revision, to }, SECRET); }
  const rep = report(s);
  assert.equal(rep.revisit.id, 'address-vs-name');
  assert.equal(rep.metrics.T, 0);
});

test('an attempt handed in blank counts as not tested, never as failed', () => {
  const s = createSession({ family: 'dns', secret: SECRET });
  for (const to of ['practice', 'transfer', 'review']) {
    submit(s, { scenarioId: current(s).scenario.public.id, revision: s.revision, answer: { diagnosisId: null, evidence: [], changeIds: [], predictionId: null } });
    advance(s, { revision: s.revision, to }, SECRET);
  }
  const rep = report(s);
  assert.deepEqual([...new Set([...Object.values(rep.skillsTransfer), ...Object.values(rep.skillsBaseline)])], ['not tested']);
  assert.equal(rep.revisit, null);
  assert.ok(rep.attempts.every((a) => Object.values(a.parts).every((v) => v === null)));
});
