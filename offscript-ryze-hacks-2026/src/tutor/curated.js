// Deterministic, offline coach. It is the default (no API key needed) and the
// fallback whenever the AI coach is unavailable or its output fails a check.
// Hints are written per SKILL, never per scenario answer, so they cannot give
// the diagnosis or the fix away. Tiers: 1 concept, 2 observation, 3 next check.
const CONCEPTS = {
  'address-vs-name': {
    concept: 'A name has to be turned into an address before anything else happens. Find out whether the app works when you skip the name step, and whether the name step itself succeeds.',
    question: 'What would you expect to see if the app is fine but its name is not?',
  },
  'dns-diagnosis': {
    concept: 'When a lookup goes wrong, ask two things: did a resolver answer at all, and if it answered, was the answer right? Different resolvers can disagree.',
    question: 'Which resolver does the laptop actually use, and how do you know?',
  },
  'local-vs-remote': {
    concept: "Split the network in two: devices on the laptop's own network, and devices beyond a router. Does everything fail, or only what is far away?",
    question: "Which of the devices in the diagram share the laptop's network?",
  },
  'gateway-routing': {
    concept: 'Traffic for another network goes to the default gateway first. That device has to exist, answer, pass traffic on, and know a way onward.',
    question: 'What does the laptop believe its gateway is, and what is really at that address?',
  },
  'host-vs-service': {
    concept: "A server can be switched on while the app on it is not answering. Separate 'can I reach the machine?' from 'does the app answer on its port?'.",
    question: 'What does a ping tell you that opening the app does not?',
  },
  'service-diagnosis': {
    concept: "If the machine answers but the app refuses connections, look at the app's own settings on the server: is it running, and on which port?",
    question: 'Which port do clients use for this app, and which port is the app using?',
  },
  'evidence-based-troubleshooting': {
    concept: 'Before choosing a fix, make sure each part of your explanation rests on an observation you actually made.',
    question: 'Which of your observations would change if your explanation were wrong?',
  },
};

const PROBE_VERB = { config: 'Read the configuration of', resolve: 'Look up the app name on', reach: 'Ping', service: 'Open the app on' };

export function curatedHint(req) {
  const c = CONCEPTS[req.targetedSkill] || CONCEPTS['evidence-based-troubleshooting'];
  if (req.tier <= 1) return { hint: c.concept, question: c.question, nextProbeId: '' };
  if (req.tier === 2) {
    const seen = req.observations.length;
    const hint = seen
      ? `You have ${seen} observation${seen === 1 ? '' : 's'} so far. Put one that worked next to one that failed, and ask what is different between the two paths.`
      : 'You have not run any checks yet. Start with the device closest to the symptom, then work outward one hop at a time.';
    return { hint, question: c.question, nextProbeId: '' };
  }
  const next = req.allowedProbeIds[0] || '';
  if (!next) return { hint: c.concept, question: c.question, nextProbeId: '' };
  const [nodeId, probe] = next.split(':');
  const node = req.nodes.find((n) => n.id === nodeId);
  return {
    hint: `A useful next check: ${PROBE_VERB[probe] || 'Check'} ${node ? node.label : nodeId}. Decide what result you expect before you run it.`,
    question: 'If the result surprises you, what would that rule out?',
    nextProbeId: next,
  };
}
