// Pure view model: no DOM, no WebGL, no network. Turns the PUBLIC scenario and
// the receipts the server returned into two things the interface draws:
//   1. layout():   where each device stands on the taped-out stage floor
//   2. litState(): what the learner's own checks have proven so far
// Nothing here guesses. A device or a line is lit only because a receipt's hop
// trace, computed by the simulator, says a packet got there.

export function netOf(cidr) {
  const p = String(cidr).split('/')[0].split('.').map(Number);
  return `${p[0]}.${p[1]}.${p[2]}.${p[3] < 128 ? 0 : 128}/25`;
}

export const linkKey = (a, b) => (a < b ? `${a}|${b}` : `${b}|${a}`);

// --- evidence -------------------------------------------------------------

// Reading a configuration is neither a success nor a failure, it is a fact.
export function outcomeOf(receipt) {
  if (receipt.probe === 'config') return 'read';
  return receipt.ok ? 'worked' : 'failed';
}

// Where a check ended: a device id, or an address where nothing answered.
export function endOf(receipt, clientId) {
  if (receipt.probe === 'config') return { node: receipt.nodeId };
  const hops = receipt.hops || [];
  const last = hops[hops.length - 1];
  if (!last) return { node: clientId };
  return last.ok ? { node: last.to } : { address: last.to, from: last.from };
}

export function litState(scenario, receipts) {
  const known = new Set(scenario.nodes.map((n) => n.id));
  const nodes = {};
  for (const n of scenario.nodes) nodes[n.id] = { reached: n.id === scenario.clientId, read: false, stopped: false };
  const links = {};
  const ghosts = [];
  for (const r of receipts) {
    if (r.probe === 'config') {
      if (nodes[r.nodeId]) nodes[r.nodeId].read = true;
      continue;
    }
    for (const h of r.hops || []) {
      if (known.has(h.to)) {
        const k = linkKey(h.from, h.to);
        if (h.ok) {
          nodes[h.to].reached = true;
          links[k] = 'ok';
        } else if (links[k] !== 'ok') {
          links[k] = 'bad';
        }
      } else if (!ghosts.some((g) => g.address === h.to)) {
        ghosts.push({ address: h.to, from: h.from });
      }
    }
    if (!r.ok) {
      const end = endOf(r, scenario.clientId);
      if (end.node && nodes[end.node]) nodes[end.node].stopped = true;
    }
  }
  return { nodes, links, ghosts };
}

// Every route from a to b may only pass through routers. Returns the devices and
// links no route can avoid: the ones that must have worked if b was reached.
function mustPass(scenario, a, b) {
  const role = Object.fromEntries(scenario.nodes.map((n) => [n.id, n.role]));
  const reaches = (noNode, noLink) => {
    const seen = new Set([a]);
    const queue = [a];
    while (queue.length) {
      const id = queue.shift();
      if (id === b) return true;
      if (id !== a && role[id] !== 'router') continue;
      for (const e of scenario.edges) {
        const to = e.from === id ? e.to : e.to === id ? e.from : null;
        if (!to || to === noNode || seen.has(to) || linkKey(e.from, e.to) === noLink) continue;
        seen.add(to);
        queue.push(to);
      }
    }
    return false;
  };
  const nodes = scenario.nodes.map((n) => n.id).filter((id) => id === b || (id !== a && !reaches(id)));
  const links = scenario.edges.map((e) => linkKey(e.from, e.to)).filter((k) => !reaches(null, k));
  return { nodes, links };
}

// After submitting, the server says one more thing: whether the app opens by
// name once the fix is applied. Light only what that single fact proves.
export function afterSubmit(scenario, lit, fixed) {
  const out = { nodes: {}, links: { ...lit.links }, ghosts: fixed ? [] : lit.ghosts };
  for (const [id, n] of Object.entries(lit.nodes)) out.nodes[id] = { ...n, stopped: fixed ? false : n.stopped };
  out.nodes[scenario.clientId].app = fixed ? 'open' : 'closed';
  if (!fixed) return out;
  for (const k of Object.keys(out.links)) if (out.links[k] === 'bad') delete out.links[k];
  // The app's server answered. So did the resolver, when only one could have.
  // tests/view-model.test.js holds this against the simulator's own traces.
  const app = scenario.nodes.filter((n) => n.id === 'app');
  const resolvers = scenario.nodes.filter((n) => n.role === 'resolver');
  for (const list of [app, resolvers]) {
    if (list.length !== 1) continue; // ambiguous: leave it dark
    const proven = mustPass(scenario, scenario.clientId, list[0].id);
    for (const id of proven.nodes) out.nodes[id].proven = true;
    for (const k of proven.links) out.links[k] = 'ok';
  }
  return out;
}

// Short state text. Colour is never the only signal.
export function stateText(scenario, id, st) {
  if (st.app) return st.app === 'open' ? 'The app opens here' : 'The app still does not open';
  if (st.proven) return 'Works with your fix';
  if (st.stopped) return id !== scenario.clientId && st.reached ? 'Reached, stopped here' : 'Stopped here';
  if (id === scenario.clientId) return st.read ? 'You are here · settings read' : 'You are here';
  if (st.reached && st.read) return 'Answered · settings read';
  if (st.reached) return 'Answered';
  if (st.read) return 'Settings read';
  return 'Not checked';
}

// --- stage layout ----------------------------------------------------------
// Units are metres-ish. x runs left to right, z towards the audience.

// The client stands well in front of the back row so name labels never collide.
const BACK_ROW = { 0: [], 1: [-3.1], 2: [-5.2, -2.1], 3: [-7.25, -4.4, -1.5] };

export function layout(scenario, { portrait = false } = {}) {
  const client = scenario.nodes.find((n) => n.id === scenario.clientId);
  const home = netOf(client.addresses[0]);
  const locals = [];
  const routers = [];
  const remotes = [];
  for (const n of scenario.nodes) {
    if (n.id === client.id) continue;
    if (n.role === 'router') routers.push(n);
    else if (n.addresses.map(netOf).includes(home)) locals.push(n);
    else remotes.push(n);
  }
  const at = {};
  const wide = locals.length > 2; // a third local device needs a wider floor
  at[client.id] = [wide ? -5.7 : -4.7, 1.85];
  const row = BACK_ROW[locals.length] || locals.map((_, i) => -5.9 + (i * 4.8) / Math.max(1, locals.length - 1));
  locals.forEach((n, i) => { at[n.id] = [row[i], -2.15]; });
  routers.forEach((n, i) => { at[n.id] = routers.length === 1 ? [1.05, 0] : [0.85 + i * 0.55, -2.6 + i * 4.7]; });
  remotes.forEach((n, i) => { at[n.id] = [4.5, remotes.length === 1 ? -0.15 : -1.5 + i * 2.8]; });

  const remoteNets = [...new Set(remotes.flatMap((n) => n.addresses.map(netOf)))];
  const areas = [{ kind: 'home', cidr: home, box: [wide ? -8.25 : -6.75, -3.15, -0.35, 3.15] }];
  if (remotes.length) areas.push({ kind: 'remote', cidr: remoteNets.join(', '), box: [2.65, -2.3, 6.35, 2.2] });

  // Free spots for an address that turned out to belong to nobody.
  const spare = { home: [[-1.6, 1.5], [-2.9, 0.1]], remote: [[4.7, 1.5], [3.4, -1.6]], other: [[1.05, -3.1]] };
  const ghostAt = (address, index = 0) => {
    let kind = 'other';
    const net = /^\d+\.\d+\.\d+\.\d+$/.test(address) ? netOf(address) : '';
    if (net === home) kind = 'home';
    else if (remoteNets.includes(net)) kind = 'remote';
    const spots = spare[kind];
    return turn(spots[index % spots.length]);
  };

  // On a tall, narrow screen the far network goes to the back instead of the side.
  function turn([x, z]) {
    return portrait ? [z * 1.12, -x * 0.86] : [x, z];
  }
  const nodes = {};
  for (const n of scenario.nodes) {
    const [x, z] = turn(at[n.id]);
    nodes[n.id] = { id: n.id, role: n.role, x, z };
  }
  return {
    nodes,
    areas: areas.map((a) => {
      const [x0, z0] = turn([a.box[0], a.box[1]]);
      const [x1, z1] = turn([a.box[2], a.box[3]]);
      return { ...a, box: [Math.min(x0, x1), Math.min(z0, z1), Math.max(x0, x1), Math.max(z0, z1)] };
    }),
    links: scenario.edges.filter((e) => nodes[e.from] && nodes[e.to]).map((e) => ({ key: linkKey(e.from, e.to), a: e.from, b: e.to })),
    ghostAt,
  };
}

// Hops from the client, for the light that spreads after a working fix.
export function distances(scenario) {
  const d = { [scenario.clientId]: 0 };
  const queue = [scenario.clientId];
  while (queue.length) {
    const id = queue.shift();
    for (const e of scenario.edges) {
      const other = e.from === id ? e.to : e.to === id ? e.from : null;
      if (other && !(other in d)) {
        d[other] = d[id] + 1;
        queue.push(other);
      }
    }
  }
  return d;
}

// --- skill graph -----------------------------------------------------------

export function skillLayers({ skills, edges }) {
  const depth = {};
  const parents = (id) => edges.filter(([, b]) => b === id).map(([a]) => a);
  const d = (id) => (depth[id] ??= parents(id).length ? 1 + Math.max(...parents(id).map(d)) : 0);
  const layers = [];
  for (const s of skills) (layers[d(s.id)] ??= []).push(s);
  return layers;
}

// Steps climb away from the viewer, or from left to right on a narrow screen.
export function skillLayout(graph, { portrait = false } = {}) {
  const layers = skillLayers(graph);
  const nodes = {};
  layers.forEach((layer, li) => layer.forEach((s, i) => {
    const gap = 4.1;
    const across = i - (layer.length - 1) / 2;
    const at = portrait ? { x: (li - 1) * 3.5, z: across * 5.4 } : { x: across * gap, z: 2.7 - li * 2.95 };
    nodes[s.id] = { id: s.id, role: `step${Math.min(li, 2)}`, ...at };
  }));
  return { nodes, areas: [], links: graph.edges.map(([a, b]) => ({ key: linkKey(a, b), a, b })), ghostAt: () => [0, 0] };
}

// --- small formatters ------------------------------------------------------

export const signed = (n) => (n == null ? 'not yet measured' : n > 0 ? `+${n}` : n < 0 ? `−${Math.abs(n)}` : '0');

// Baseline only: which control to use next. About the interface, never the network.
// The guided tour: one sentence for wherever the visitor is. Like nextStep, it
// talks about the method and the controls, never about what is wrong.
// `ready` means the skip button is the suggested next move.
export function tourStep({ view, submitted, receipts = 0, hints = 0, cited = 0, filled = 0, skipped = false }) {
  const at = (step, text, ready = false) => ({ step, of: 5, text, ready });
  if (view === 'baseline') {
    if (submitted) return at(1, 'Every point comes with a reason. Continue when you are ready.');
    if (!receipts) return at(1, 'You start alone. Pick a device and run a check. Light shows how far it gets.');
    if (receipts === 1) return at(1, 'Run one more on a different device, and compare where the light stops.');
    return at(1, 'That is how evidence works here. Now meet the coach.', true);
  }
  if (view === 'practice') {
    if (submitted) return at(2, 'Now switch the coach off.');
    if (!hints) return at(2, 'The amber lamp is the coach. Press “Ask for a hint”.');
    if (hints < 3) return at(2, 'Ask again. Each hint goes one step further.');
    return at(2, 'The coach helps, but it never had the answer. Now switch it off.', true);
  }
  if (view === 'switch') return at(3, 'The coach is gone. Same skill, new network.');
  if (view === 'transfer') {
    if (submitted) return at(4, 'Now see what was shown without help.');
    if (receipts < 3) return at(4, 'Your turn. Find something that works, something that fails, and settings that explain why.');
    if (cited < 3) return at(4, 'Tick “Cite” on the checks that support your answer.');
    if (filled < 4) return at(4, 'Now fill in Diagnosis, Fix and Prediction.');
    return at(4, 'Submit. Light runs through to the app only if your fix works.');
  }
  if (skipped) return at(5, 'You skipped ahead, so there is nothing to compare yet. Play all three to see the gap.', true);
  return at(5, 'This is the point: what you did with help and what you did without it, kept apart.', true);
}

export function nextStep({ receipts, cited, answer }) {
  if (!receipts) return 'Pick a device on the floor, then run a check on it.';
  if (!cited) return 'Run more checks, then tick “Cite” on the ones that support your answer.';
  if (!answer.diagnosisId) return 'Choose a diagnosis when the evidence is enough.';
  if (!answer.changes) return 'Choose a fix. You can preview what it edits first.';
  if (!answer.predictionId) return 'Predict what you will see after the fix.';
  return 'All four parts are filled in. Submit when you are ready.';
}
