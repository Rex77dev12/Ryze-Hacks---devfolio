// The skill graph. Edges point from a prerequisite to the skill that builds on it.
export const SKILLS = [
  { id: 'local-vs-remote', label: 'Tell local from remote failures' },
  { id: 'gateway-routing', label: 'Diagnose gateways and routes' },
  { id: 'address-vs-name', label: 'Tell address problems from name problems' },
  { id: 'dns-diagnosis', label: 'Diagnose name resolution' },
  { id: 'host-vs-service', label: 'Tell a down host from a stopped service' },
  { id: 'service-diagnosis', label: 'Diagnose service configuration' },
  { id: 'evidence-based-troubleshooting', label: 'Troubleshoot from evidence' },
];

export const SKILL_EDGES = [
  ['local-vs-remote', 'gateway-routing'],
  ['address-vs-name', 'dns-diagnosis'],
  ['host-vs-service', 'service-diagnosis'],
  ['gateway-routing', 'evidence-based-troubleshooting'],
  ['dns-diagnosis', 'evidence-based-troubleshooting'],
  ['service-diagnosis', 'evidence-based-troubleshooting'],
];

export const STATUS = {
  NOT_TESTED: 'not tested',
  NEEDS_PRACTICE: 'needs practice',
  DEMONSTRATED: 'demonstrated in this attempt',
};

// Kahn's algorithm; throws on unknown nodes or a cycle.
export function topoOrder(skills = SKILLS, edges = SKILL_EDGES) {
  const ids = new Set(skills.map((s) => s.id));
  const indeg = new Map([...ids].map((id) => [id, 0]));
  const out = new Map([...ids].map((id) => [id, []]));
  for (const [a, b] of edges) {
    if (!ids.has(a) || !ids.has(b)) throw new Error(`edge names unknown skill: ${a} -> ${b}`);
    out.get(a).push(b);
    indeg.set(b, indeg.get(b) + 1);
  }
  const queue = [...ids].filter((id) => indeg.get(id) === 0);
  const order = [];
  while (queue.length) {
    const id = queue.shift();
    order.push(id);
    for (const n of out.get(id)) {
      indeg.set(n, indeg.get(n) - 1);
      if (indeg.get(n) === 0) queue.push(n);
    }
  }
  if (order.length !== ids.size) throw new Error('skill graph has a cycle');
  return order;
}

topoOrder(); // fail fast at import if the shipped graph is ever broken

// Skill statuses from one graded attempt (result.skills is a map id -> boolean).
// An attempt handed in with every part empty shows nothing either way, so its
// skills count as not tested, never as failed.
export function skillStatuses(result) {
  const out = {};
  if (result && result.parts && Object.values(result.parts).every((v) => v === null)) return skillStatuses(null);
  for (const s of SKILLS) {
    if (!result || !(s.id in result.skills)) out[s.id] = STATUS.NOT_TESTED;
    else out[s.id] = result.skills[s.id] ? STATUS.DEMONSTRATED : STATUS.NEEDS_PRACTICE;
  }
  return out;
}
