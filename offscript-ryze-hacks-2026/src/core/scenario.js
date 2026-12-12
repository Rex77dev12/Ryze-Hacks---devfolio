// Builds one playable scenario from a family template and a seed, and splits it
// into a PUBLIC view (safe to send to the browser) and a PRIVATE record (model,
// answer key, change appliers) that never leaves the server.
import { makeRng } from './rng.js';
import { DIAGNOSES, PREDICTIONS, PROBES, FAMILIES } from './catalog.js';
import { ROLE_PROBES } from './probes.js';
import { edgesFor } from './families/common.js';
import * as dns from './families/dns.js';
import * as gateway from './families/gateway.js';
import * as service from './families/service.js';

export const TEMPLATES = { dns, gateway, service };

export function generateScenario({ id, family, phase, seed }) {
  const tpl = TEMPLATES[family];
  if (!tpl || typeof tpl[phase] !== 'function') throw new Error('unknown family or phase');
  const variant = tpl[phase](makeRng(seed));
  // Opaque, shuffled change ids so position and id say nothing about the answer.
  const order = makeRng((seed ^ 0x5bd1e995) >>> 0).shuffle(variant.changes);
  const changeIdToKey = {};
  const changeOptions = order.map((c, i) => {
    const cid = `c${i + 1}`;
    changeIdToKey[cid] = c.key;
    return { id: cid, label: c.label };
  });
  const nodes = Object.values(variant.model.hosts).map((h) => ({
    id: h.id,
    label: h.label,
    role: h.role,
    addresses: h.ifaces.map((i) => `${i.ip}/${i.prefix}`),
    probes: ROLE_PROBES[h.role].map((p) => ({ id: p, label: PROBES[p].label })),
  }));
  const pub = {
    id,
    family,
    familyTitle: FAMILIES[family].title,
    phase,
    title: variant.title,
    symptoms: variant.symptoms.slice(),
    app: { name: variant.model.app.name, port: variant.model.app.port },
    clientId: variant.model.clientId,
    nodes,
    edges: edgesFor(variant.model),
    diagnosisOptions: DIAGNOSES.map((d) => ({ ...d })),
    changeOptions,
    predictionOptions: PREDICTIONS.map((p) => ({ ...p })),
    maxChanges: 2,
    maxEvidence: 6,
  };
  const priv = {
    id,
    family,
    phase,
    seed,
    variantId: variant.variantId,
    model: variant.model,
    changes: variant.changes,
    changeIdToKey,
    key: variant.key,
  };
  return { public: pub, private: priv };
}
