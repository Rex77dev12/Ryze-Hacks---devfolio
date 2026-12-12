// A small, deterministic model of a fictional network. It answers four kinds
// of probe (config, resolve, reach, service) from the model alone. Nothing here
// opens a socket, runs a command or touches a real address: all addresses are
// documentation ranges (RFC 5737) and all names end in .test (RFC 6761).
//
// Simplifications (documented for students in docs/SCENARIOS.md):
// - one subnet per segment; any two hosts in the same subnet can talk directly
// - return traffic is assumed symmetric
// - "service" success means the app accepted a connection on the port, which is
//   not the same as full application health in a real network.

export function ipToInt(ip) {
  const parts = String(ip).split('.').map(Number);
  if (parts.length !== 4 || parts.some((p) => !Number.isInteger(p) || p < 0 || p > 255)) {
    throw new Error(`bad ip ${ip}`);
  }
  return ((parts[0] << 24) >>> 0) + (parts[1] << 16) + (parts[2] << 8) + parts[3];
}

export function inSubnet(ip, net, prefix) {
  const mask = prefix === 0 ? 0 : (0xffffffff << (32 - prefix)) >>> 0;
  return ((ipToInt(ip) & mask) >>> 0) === ((ipToInt(net) & mask) >>> 0);
}

export function networkOf(ip, prefix) {
  const mask = prefix === 0 ? 0 : (0xffffffff << (32 - prefix)) >>> 0;
  const n = (ipToInt(ip) & mask) >>> 0;
  return [n >>> 24, (n >>> 16) & 255, (n >>> 8) & 255, n & 255].join('.');
}

export function cloneModel(model) {
  return structuredClone(model);
}

export function hostById(model, id) {
  return model.hosts[id] || null;
}

export function hostByIp(model, ip) {
  return Object.values(model.hosts).find((h) => h.ifaces.some((i) => i.ip === ip)) || null;
}

function onLinkIface(host, ip) {
  return host.ifaces.find((i) => inSubnet(ip, i.ip, i.prefix)) || null;
}

function routeFor(host, ip) {
  let best = null;
  for (const r of host.routes || []) {
    if (inSubnet(ip, r.net, r.prefix) && (!best || r.prefix > best.prefix)) best = r;
  }
  return best;
}

// Trace a packet from host `srcId` to `dstIp`. Returns { ok, reason, hops }.
// hops: [{ from, to, ok }] where `to` is a host id, or the raw ip when nothing answers.
export function trace(model, srcId, dstIp) {
  const hops = [];
  let cur = hostById(model, srcId);
  const seen = new Set();
  for (let step = 0; step < 8; step += 1) {
    if (!cur.up) return { ok: false, reason: 'source-down', hops };
    if (cur.ifaces.some((i) => i.ip === dstIp)) return { ok: true, reason: 'delivered', hops };
    seen.add(cur.id);
    if (onLinkIface(cur, dstIp)) {
      const dst = hostByIp(model, dstIp);
      if (!dst || !dst.up) {
        hops.push({ from: cur.id, to: dst ? dst.id : dstIp, ok: false });
        return { ok: false, reason: 'no-reply', hops };
      }
      hops.push({ from: cur.id, to: dst.id, ok: true });
      return { ok: true, reason: 'delivered', hops };
    }
    const route = cur.forwards ? routeFor(cur, dstIp) : null;
    const nextHop = route ? route.via : cur.gateway;
    if (!nextHop) return { ok: false, reason: cur.forwards ? 'no-route' : 'no-gateway', hops, at: cur.id };
    if (!onLinkIface(cur, nextHop)) return { ok: false, reason: 'gateway-off-link', hops, at: cur.id };
    const nh = hostByIp(model, nextHop);
    if (!nh || !nh.up) {
      hops.push({ from: cur.id, to: nh ? nh.id : nextHop, ok: false });
      return { ok: false, reason: 'gateway-no-reply', hops, at: cur.id };
    }
    if (!nh.forwards) {
      hops.push({ from: cur.id, to: nh.id, ok: true });
      return { ok: false, reason: 'not-forwarded', hops, at: nh.id };
    }
    if (seen.has(nh.id)) return { ok: false, reason: 'loop', hops, at: nh.id };
    hops.push({ from: cur.id, to: nh.id, ok: true });
    cur = nh;
  }
  return { ok: false, reason: 'too-many-hops', hops };
}

// DNS lookup of `name` from the client, either through the client's configured
// resolver (resolverId = null) or by asking one resolver directly.
export function lookup(model, name, resolverId = null) {
  const client = hostById(model, model.clientId);
  let resolverIp;
  if (resolverId) {
    const r = hostById(model, resolverId);
    resolverIp = r.ifaces[0].ip;
  } else {
    resolverIp = client.dns;
    if (!resolverIp) return { ok: false, kind: 'no-resolver', resolverIp: null, path: { hops: [] } };
  }
  const path = trace(model, client.id, resolverIp);
  if (!path.ok) return { ok: false, kind: 'timeout', resolverIp, path };
  const resolver = hostByIp(model, resolverIp);
  if (!resolver.dnsServer || !resolver.dnsServer.running) return { ok: false, kind: 'refused', resolverIp, path };
  const answer = resolver.dnsServer.records[name];
  if (!answer) return { ok: false, kind: 'nxdomain', resolverIp, path };
  return { ok: true, kind: 'answer', address: answer, resolverIp, path };
}

// Open the app at an address (or by name) on a port, from the client.
export function openApp(model, { name = null, ip = null, port }) {
  let address = ip;
  let dns = null;
  if (name) {
    dns = lookup(model, name);
    if (!dns.ok) return { ok: false, stage: 'name', dns, port };
    address = dns.address;
  }
  const path = trace(model, model.clientId, address);
  if (!path.ok) return { ok: false, stage: 'network', dns, address, path, port };
  const host = hostByIp(model, address);
  const svc = (host.services || []).find((s) => s.running && s.listenPort === port);
  if (!svc) return { ok: false, stage: 'service', dns, address, path, port, host: host.id };
  return { ok: true, stage: 'done', dns, address, path, port, host: host.id, service: svc.name };
}

// The end-to-end goal every scenario is about: the student laptop opens the app by name.
export function goalMet(model) {
  return openApp(model, { name: model.app.name, port: model.app.port }).ok;
}
