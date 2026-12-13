// Records the landing page's networks from the real simulator, so the first
// thing a visitor sees is genuine output and not a drawing. Uses its own seed,
// which neither demo mode nor any session uses, and writes public fields only.
//   node scripts/record-preview.mjs          write public/preview.json
import { writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { generateScenario } from '../src/core/scenario.js';
import { runProbe } from '../src/core/probes.js';
import { FAMILY_ORDER } from '../src/core/catalog.js';

const SEED = 20261218;

export function recordPreview() {
  const out = {};
  for (const family of FAMILY_ORDER) {
    const sc = generateScenario({ id: `preview-${family}`, family, phase: 'baseline', seed: SEED });
    const { nodes, edges, clientId, app, title } = sc.public;
    const router = nodes.find((n) => n.role === 'router');
    // One check that works and the symptom itself. Nothing that names the fault.
    const checks = [[router.id, 'reach'], [clientId, 'service']];
    out[family] = {
      title, app, clientId, edges,
      nodes: nodes.map(({ id, label, role, addresses }) => ({ id, label, role, addresses })),
      receipts: checks.map(([nodeId, probe], i) => {
        const r = runProbe(sc.private.model, nodeId, probe);
        return { id: `p${i + 1}`, nodeId, probe, observation: r.observation, hops: r.hops, ok: Boolean(r.ok) };
      }),
    };
  }
  return out;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  await writeFile(new URL('../public/preview.json', import.meta.url), `${JSON.stringify(recordPreview(), null, 1)}\n`);
  console.log('wrote public/preview.json');
}
