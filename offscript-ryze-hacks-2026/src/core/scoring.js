// Server-authoritative grading. 100 points:
//   Diagnosis 30 · Evidence 30 (3 groups × 10) · Correction 25 · Prediction 15.
// A part the learner did not attempt scores null (shown as "not attempted"),
// never a silent 0. There is no time penalty. Every point comes with a reason.
import { cloneModel, goalMet } from './netsim.js';
import { DIAGNOSES, PREDICTIONS } from './catalog.js';

export const WEIGHTS = { diagnosis: 30, evidence: 30, correction: 25, prediction: 15 };
const PER_GROUP = 10;

const label = (list, id) => (list.find((x) => x.id === id) || {}).label || id;

// Max bipartite matching: each receipt may support at most one evidence group.
function matchGroups(groups, receipts) {
  const owner = new Map(); // receiptId -> group index
  const fits = groups.map((g) => receipts.filter((r) => g.probes.some(([n, p]) => n === r.nodeId && p === r.probe)));
  function tryGroup(gi, seen) {
    for (const r of fits[gi]) {
      if (seen.has(r.id)) continue;
      seen.add(r.id);
      if (!owner.has(r.id) || tryGroup(owner.get(r.id), seen)) {
        owner.set(r.id, gi);
        return true;
      }
    }
    return false;
  }
  const covered = groups.map((_, gi) => tryGroup(gi, new Set()));
  return covered;
}

export function grade(priv, attemptReceipts, submission) {
  const reasons = [];
  const parts = {};
  const groupsCovered = {};

  // Diagnosis
  if (!submission.diagnosisId) {
    parts.diagnosis = null;
    reasons.push({ part: 'diagnosis', text: 'No diagnosis was chosen.' });
  } else {
    const ok = priv.key.diagnoses.includes(submission.diagnosisId);
    parts.diagnosis = ok ? WEIGHTS.diagnosis : 0;
    reasons.push({
      part: 'diagnosis',
      text: ok
        ? `Correct: "${label(DIAGNOSES, submission.diagnosisId)}".`
        : `"${label(DIAGNOSES, submission.diagnosisId)}" does not match the evidence in this scenario.`,
    });
  }

  // Evidence: only this attempt's receipts count; duplicates count once.
  const ids = submission.evidence || [];
  if (!ids.length) {
    parts.evidence = null;
    reasons.push({ part: 'evidence', text: 'No observations were cited as evidence.' });
  } else {
    const own = new Map(attemptReceipts.map((r) => [r.id, r]));
    const unique = [...new Set(ids)];
    if (unique.length < ids.length) reasons.push({ part: 'evidence', text: 'Repeated citations of the same observation were counted once.' });
    const foreign = unique.filter((id) => !own.has(id));
    if (foreign.length) reasons.push({ part: 'evidence', text: `${foreign.length} cited observation(s) are not from this scenario and were ignored.` });
    const cited = unique.filter((id) => own.has(id)).map((id) => own.get(id));
    const covered = matchGroups(priv.key.groups, cited);
    let pts = 0;
    priv.key.groups.forEach((g, i) => {
      groupsCovered[g.id] = covered[i];
      if (covered[i]) pts += PER_GROUP;
      reasons.push({ part: 'evidence', text: covered[i] ? `Supported: ${g.label}.` : `Missing support: ${g.label}.` });
    });
    parts.evidence = pts;
  }

  // Correction: apply the chosen changes to a COPY and run the goal check.
  const changeIds = submission.changeIds || [];
  let fixed = false;
  if (!changeIds.length) {
    parts.correction = null;
    reasons.push({ part: 'correction', text: 'No change was proposed.' });
  } else {
    const keys = [...new Set(changeIds)].map((cid) => priv.changeIdToKey[cid]);
    const model = cloneModel(priv.model);
    for (const k of keys) priv.changes.find((c) => c.key === k).apply(model);
    fixed = goalMet(model);
    const extra = keys.filter((k) => !priv.key.validChanges.includes(k));
    if (fixed && !extra.length) {
      parts.correction = WEIGHTS.correction;
      reasons.push({ part: 'correction', text: 'In the simulator, your change makes the app open by name.' });
    } else if (fixed) {
      parts.correction = 15;
      reasons.push({ part: 'correction', text: 'The app opens, but you also made a change the fix did not need.' });
    } else {
      parts.correction = 0;
      reasons.push({ part: 'correction', text: 'In the simulator, the app still does not open by name after your change.' });
    }
  }

  // Prediction
  if (!submission.predictionId) {
    parts.prediction = null;
    reasons.push({ part: 'prediction', text: 'No prediction was made.' });
  } else {
    const ok = submission.predictionId === priv.key.prediction;
    parts.prediction = ok ? WEIGHTS.prediction : 0;
    reasons.push({
      part: 'prediction',
      text: ok ? 'Your prediction of the outcome was right.' : `Expected outcome: "${label(PREDICTIONS, priv.key.prediction)}".`,
    });
  }

  const total = Object.values(parts).reduce((s, v) => s + (v || 0), 0);

  // Skills shown in this attempt (keys present = tested).
  const skills = {};
  for (const g of priv.key.groups) {
    const s = priv.key.skills[g.id];
    const ok = Boolean(groupsCovered[g.id]) && (g.id !== 'G3' || parts.diagnosis === WEIGHTS.diagnosis);
    skills[s] = s in skills ? skills[s] && ok : ok;
  }
  skills['evidence-based-troubleshooting'] = parts.evidence === WEIGHTS.evidence && parts.correction === WEIGHTS.correction && parts.diagnosis === WEIGHTS.diagnosis;

  return { total, parts, reasons, groups: groupsCovered, skills, fixedInSimulator: fixed };
}
