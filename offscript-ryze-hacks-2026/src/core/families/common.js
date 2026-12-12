// Helpers shared by the scenario family templates.

export const CAMPUSES = ['northfield', 'harbor', 'ridgeway', 'lakeside', 'kestrel', 'summit', 'elmwood', 'bayview'];

// Documentation-only address blocks (RFC 5737), split into /25 halves so
// different phases can sit on genuinely different subnets.
export const LOCAL_NETS = ['192.0.2.0', '192.0.2.128', '203.0.113.0', '203.0.113.128'];
export const REMOTE_NETS = ['198.51.100.0', '198.51.100.128'];
export const PREFIX = 25;

export function addr(base, offset) {
  const p = base.split('.').map(Number);
  return `${p[0]}.${p[1]}.${p[2]}.${p[3] + offset}`;
}

export function host(id, label, role, ip, extra = {}) {
  return {
    id,
    label,
    role,
    ifaces: [{ ip, prefix: PREFIX }],
    gateway: null,
    dns: null,
    forwards: false,
    routes: [],
    up: true,
    dnsServer: null,
    services: [],
    ...extra,
  };
}

export function router(id, label, ips, extra = {}) {
  return { ...host(id, label, 'router', ips[0], extra), ifaces: ips.map((ip) => ({ ip, prefix: PREFIX })), forwards: true, ...extra };
}

export function buildModel(hosts, clientId, app) {
  const map = {};
  for (const h of hosts) map[h.id] = h;
  return { hosts: map, clientId, app };
}

// Distinct host offsets inside a /25 (1..126), deterministic from rng.
export function offsets(rng, n) {
  const pool = [];
  for (let i = 2; i <= 120; i += 1) pool.push(i);
  return rng.sample(pool, n);
}

export function laptopLabel(rng) {
  return `laptop-${rng.int(10, 98)}`;
}

// Edges for drawing: client segment members connect to a switch-like hub; we
// simply list the links a student would expect to see in a diagram.
export function edgesFor(model) {
  const hosts = Object.values(model.hosts);
  const edges = [];
  for (let i = 0; i < hosts.length; i += 1) {
    for (let j = i + 1; j < hosts.length; j += 1) {
      const a = hosts[i];
      const b = hosts[j];
      const shared = a.ifaces.some((x) => b.ifaces.some((y) => sameNet(x, y)));
      if (shared && (a.role === 'router' || b.role === 'router' || a.id === model.clientId || b.id === model.clientId)) {
        edges.push({ from: a.id, to: b.id });
      }
    }
  }
  return edges;
}

function sameNet(x, y) {
  const n = (ip) => ip.split('.').map(Number);
  const a = n(x.ip);
  const b = n(y.ip);
  return a[0] === b[0] && a[1] === b[1] && a[2] === b[2] && (a[3] < 128) === (b[3] < 128);
}
