// Test-only helpers. The "solver" reads the private answer key from the
// server-side session object, which real clients never see.
import { current } from '../src/core/session.js';

export function idealPlay(session) {
  const a = current(session);
  const priv = a.scenario.private;
  const probes = priv.key.groups.map((g) => g.probes[0]);
  const keyToId = Object.fromEntries(Object.entries(priv.changeIdToKey).map(([id, k]) => [k, id]));
  return {
    probes,
    answer: (receipts) => ({
      diagnosisId: priv.key.diagnoses[0],
      evidence: receipts.slice(0, 6).map((r) => r.id),
      changeIds: [keyToId[priv.key.validChanges[0]]],
      predictionId: priv.key.prediction,
    }),
  };
}

export function wrongAnswer(session) {
  const a = current(session);
  const priv = a.scenario.private;
  const pub = a.scenario.public;
  const badChange = Object.entries(priv.changeIdToKey).find(([, k]) => !priv.key.validChanges.includes(k))[0];
  return {
    diagnosisId: pub.diagnosisOptions.find((d) => !priv.key.diagnoses.includes(d.id)).id,
    evidence: [],
    changeIds: [badChange],
    predictionId: pub.predictionOptions.find((p) => p.id !== priv.key.prediction).id,
  };
}
