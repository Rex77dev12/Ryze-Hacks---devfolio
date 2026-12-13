// The browser turns receipts into light. These tests hold that picture to the
// simulator: nothing on the stage may look proven unless it was.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { litState, afterSubmit, stateText, layout, outcomeOf, linkKey, netOf, distances, skillLayout, nextStep, tourStep, signed } from '../public/model.js';
import { recordPreview } from '../scripts/record-preview.mjs';
import { generateScenario } from '../src/core/scenario.js';
import { runProbe } from '../src/core/probes.js';
import { cloneModel, goalMet } from '../src/core/netsim.js';
import { SKILLS, SKILL_EDGES } from '../src/core/skills.js';
import { FAMILY_ORDER, PHASES } from '../src/core/catalog.js';

function* scenarios(seeds = 12) {
  for (const family of FAMILY_ORDER) for (const phase of PHASES) for (let seed = 1; seed <= seeds; seed += 1) yield { family, phase, ...generateScenario({ id: 'sc_abcdefghijkl', family, phase, seed: seed * 7919 }) };
}
const ask = (model, node, probe, i = 1) => { const r = runProbe(model, node, probe); return { id: `r${i}`, nodeId: node, probe, observation: r.observation, hops: r.hops, ok: Boolean(r.ok) }; };

test('before any check only the laptop is lit', () => {
  for (const { public: sc } of scenarios(3)) {
    const lit = litState(sc, []);
    for (const n of sc.nodes) assert.equal(lit.nodes[n.id].reached, n.id === sc.clientId);
    assert.deepEqual(lit.links, {});
    assert.deepEqual(lit.ghosts, []);
  }
});

test('a device is lit only when a hop in some receipt reached it', () => {
  for (const { public: sc, private: priv } of scenarios()) {
    const receipts = sc.nodes.flatMap((n) => n.probes.map((p) => [n.id, p.id])).map(([n, p], i) => ask(priv.model, n, p, i + 1));
    const reached = new Set([sc.clientId, ...receipts.flatMap((r) => (r.hops || []).filter((h) => h.ok).map((h) => h.to))]);
    const lit = litState(sc, receipts);
    for (const n of sc.nodes) assert.equal(lit.nodes[n.id].reached, reached.has(n.id), `${sc.title}: ${n.label}`);
    for (const [key, v] of Object.entries(lit.links)) {
      const seen = receipts.flatMap((r) => r.hops || []).filter((h) => linkKey(h.from, h.to) === key);
      assert.equal(v, seen.some((h) => h.ok) ? 'ok' : 'bad');
    }
    for (const g of lit.ghosts) assert.ok(!sc.nodes.some((n) => n.addresses.some((a) => a.startsWith(`${g.address}/`))), 'a ghost is an address nobody owns');
  }
});

test('reading settings is neither a success nor a failure', () => {
  assert.equal(outcomeOf({ probe: 'config', ok: false }), 'read');
  assert.equal(outcomeOf({ probe: 'reach', ok: true }), 'worked');
  assert.equal(outcomeOf({ probe: 'service', ok: false }), 'failed');
});

test('after a working fix, only devices the simulator really used are lit', () => {
  let fixes = 0;
  for (const { public: sc, private: priv } of scenarios()) {
    const sets = priv.changes.flatMap((a, i) => [[a], ...priv.changes.slice(i + 1).map((b) => [a, b])]);
    for (const changes of sets) {
      const model = cloneModel(priv.model);
      for (const c of changes) c.apply(model);
      if (!goalMet(model)) continue;
      fixes += 1;
      const used = new Set(['resolve', 'service'].flatMap((p) => runProbe(model, sc.clientId, p).hops.filter((h) => h.ok)).flatMap((h) => [h.to, linkKey(h.from, h.to)]));
      const lit = afterSubmit(sc, litState(sc, []), true);
      for (const [id, n] of Object.entries(lit.nodes)) if (n.proven) assert.ok(used.has(id), `${sc.title}: ${id} was lit but not used`);
      for (const key of Object.keys(lit.links)) assert.ok(used.has(key), `${sc.title}: link ${key} was lit but not used`);
      assert.ok(lit.nodes.app.proven, 'the app server itself is lit');
    }
  }
  assert.ok(fixes > 100);
});

test('a fix that does not work lights nothing and says so', () => {
  for (const { public: sc } of scenarios(2)) {
    const lit = afterSubmit(sc, litState(sc, []), false);
    assert.ok(Object.values(lit.nodes).every((n) => !n.proven));
    assert.equal(stateText(sc, sc.clientId, lit.nodes[sc.clientId]), 'The app still does not open');
  }
});

test('every state has words, not only a colour', () => {
  const { public: sc } = scenarios(1).next().value;
  const other = sc.nodes.find((n) => n.id !== sc.clientId).id;
  const states = [{}, { reached: true }, { read: true }, { reached: true, read: true }, { stopped: true }, { reached: true, stopped: true }, { proven: true }];
  const words = states.map((st) => stateText(sc, other, st));
  assert.equal(new Set(words).size, states.length, 'each state reads differently');
});

test('the stage places every device and keeps them apart', () => {
  for (const { public: sc } of scenarios(2)) {
    for (const portrait of [false, true]) {
      const L = layout(sc, { portrait });
      const spots = sc.nodes.map((n) => L.nodes[n.id]);
      assert.equal(spots.filter(Boolean).length, sc.nodes.length);
      assert.equal(L.links.length, sc.edges.length);
      for (let i = 0; i < spots.length; i += 1) for (let j = i + 1; j < spots.length; j += 1) assert.ok(Math.hypot(spots[i].x - spots[j].x, spots[i].z - spots[j].z) > 1.9, `${sc.title}: two devices overlap`);
      const home = L.areas.find((a) => a.kind === 'home');
      const client = L.nodes[sc.clientId];
      assert.ok(client.x > home.box[0] && client.x < home.box[2] && client.z > home.box[1] && client.z < home.box[3], 'the laptop stands inside its own network');
    }
    assert.equal(Object.keys(distances(sc)).length, sc.nodes.length, 'every device is connected');
  }
});

test('the skill steps follow the skill graph', () => {
  const L = skillLayout({ skills: SKILLS, edges: SKILL_EDGES });
  for (const [a, b] of SKILL_EDGES) assert.ok(L.nodes[a].z > L.nodes[b].z, `${a} stands in front of ${b}`);
});

test('the landing preview is a current recording of the simulator and holds no private data', async () => {
  const text = await readFile(new URL('../public/preview.json', import.meta.url), 'utf8');
  assert.deepEqual(JSON.parse(text), recordPreview(), 'run: node scripts/record-preview.mjs');
  const networks = Object.values(JSON.parse(text)).map((n) => JSON.stringify(n)).join(); // without the family names
  for (const banned of ['"validChanges":', '"diagnoses":', '"key":', '"groups":', '"dnsServer":', '"gateway":', '"records":', '"listenPort":', '"running":', '"variantId":', '"seed":', '"model":']) assert.ok(!networks.includes(banned), `preview leaks ${banned}`);
});

test('the next-step line is about the controls, never about the network', () => {
  const steps = [
    { receipts: 0, cited: 0, answer: {} },
    { receipts: 2, cited: 0, answer: {} },
    { receipts: 2, cited: 1, answer: {} },
    { receipts: 2, cited: 1, answer: { diagnosisId: 'x' } },
    { receipts: 2, cited: 1, answer: { diagnosisId: 'x', changes: 1 } },
    { receipts: 2, cited: 1, answer: { diagnosisId: 'x', changes: 1, predictionId: 'y' } },
  ].map(nextStep);
  assert.equal(new Set(steps).size, steps.length);
  for (const s of steps) assert.doesNotMatch(s, /\b(dns|gateway|routers?|routes?|ports?|resolver|server)\b/i);
});

test('every tour line is different, stays in order and never hints at the fault', () => {
  const lines = [
    { view: 'baseline' }, { view: 'baseline', receipts: 1 }, { view: 'baseline', receipts: 2 }, { view: 'baseline', submitted: true },
    { view: 'practice' }, { view: 'practice', hints: 1 }, { view: 'practice', hints: 3 }, { view: 'practice', submitted: true },
    { view: 'switch' },
    { view: 'transfer' }, { view: 'transfer', receipts: 3 }, { view: 'transfer', receipts: 3, cited: 3 }, { view: 'transfer', receipts: 3, cited: 3, filled: 4 }, { view: 'transfer', submitted: true },
    { view: 'review', skipped: true }, { view: 'review' },
  ].map(tourStep);
  assert.equal(new Set(lines.map((l) => l.text)).size, lines.length);
  for (const l of lines) {
    assert.ok(l.step >= 1 && l.step <= l.of);
    assert.doesNotMatch(l.text, /\b(dns|gateway|routers?|routes?|ports?|resolver|server)\b/i);
  }
  assert.deepEqual(lines.map((l) => l.step), [...lines.map((l) => l.step)].sort());
});

test('small formatters', () => {
  assert.equal(netOf('192.0.2.130/25'), '192.0.2.128/25');
  assert.equal(linkKey('b', 'a'), linkKey('a', 'b'));
  assert.deepEqual([signed(12), signed(-5), signed(0), signed(null)], ['+12', '−5', '0', 'not yet measured']);
});
