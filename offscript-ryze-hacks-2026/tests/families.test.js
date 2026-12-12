import test from 'node:test';
import assert from 'node:assert/strict';
import { makeRng } from '../src/core/rng.js';
import { cloneModel, goalMet, hostById } from '../src/core/netsim.js';
import { runProbe, ROLE_PROBES } from '../src/core/probes.js';
import { DIAGNOSES, PREDICTIONS, FAMILY_ORDER, PHASES } from '../src/core/catalog.js';
import * as dns from '../src/core/families/dns.js';
import * as gateway from '../src/core/families/gateway.js';
import * as service from '../src/core/families/service.js';

const FAMILIES = { dns, gateway, service };
const SEEDS = Array.from({ length: 40 }, (_, i) => 1000 + i * 7919);

function applyAll(variant, keys) {
  const m = cloneModel(variant.model);
  for (const k of keys) variant.changes.find((c) => c.key === k).apply(m);
  return m;
}

for (const fam of FAMILY_ORDER) {
  for (const phase of PHASES) {
    test(`${fam}/${phase}: broken at start, fixed by the valid change, not by any decoy (${SEEDS.length} seeds)`, () => {
      for (const seed of SEEDS) {
        const v = FAMILIES[fam][phase](makeRng(seed));
        assert.equal(goalMet(v.model), false, `${v.variantId} seed ${seed} should start broken`);
        const valid = v.key.validChanges;
        for (const k of valid) {
          assert.ok(goalMet(applyAll(v, [k])), `${v.variantId} seed ${seed}: ${k} should fix it`);
        }
        for (const c of v.changes) {
          if (valid.includes(c.key)) continue;
          assert.equal(goalMet(applyAll(v, [c.key])), false, `${v.variantId} seed ${seed}: decoy ${c.key} must not fix it`);
        }
        const keys = v.changes.map((c) => c.key);
        assert.equal(new Set(keys).size, keys.length, 'change keys unique');
        const labels = v.changes.map((c) => c.label);
        assert.equal(new Set(labels).size, labels.length, `${v.variantId} seed ${seed}: change labels unique`);
      }
    });

    test(`${fam}/${phase}: key and evidence groups are consistent`, () => {
      for (const seed of SEEDS) {
        const v = FAMILIES[fam][phase](makeRng(seed));
        for (const d of v.key.diagnoses) assert.ok(DIAGNOSES.some((x) => x.id === d));
        assert.ok(PREDICTIONS.some((x) => x.id === v.key.prediction));
        assert.equal(v.key.groups.length, 3);
        const ips = new Set();
        for (const h of Object.values(v.model.hosts)) for (const i of h.ifaces) {
          assert.ok(!ips.has(i.ip), `${v.variantId} seed ${seed}: duplicate ip ${i.ip}`);
          ips.add(i.ip);
          const last = Number(i.ip.split('.')[3]);
          assert.ok(last >= 1 && last <= 254, `bad ip ${i.ip}`);
        }
        for (const g of v.key.groups) {
          assert.ok(g.probes.length >= 1);
          for (const [target, probe] of g.probes) {
            const h = hostById(v.model, target);
            assert.ok(h, `${v.variantId}: group ${g.id} names unknown node ${target}`);
            assert.ok(ROLE_PROBES[h.role].includes(probe), `${v.variantId}: ${probe} not allowed on ${target}`);
            const r = runProbe(v.model, target, probe);
            assert.equal(typeof r.observation, 'string');
          }
        }
      }
    });
  }
}

test('same seed gives the same scenario; different seeds vary', () => {
  const a = dns.baseline(makeRng(42));
  const b = dns.baseline(makeRng(42));
  assert.deepEqual(a.model, b.model);
  const surfaces = new Set(SEEDS.map((s) => JSON.stringify(gateway.transfer(makeRng(s)).model)));
  assert.ok(surfaces.size > SEEDS.length / 2);
});
