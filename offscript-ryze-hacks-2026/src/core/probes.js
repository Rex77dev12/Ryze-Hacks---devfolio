// Turns a probe on a node into a plain-language observation plus the hop trace
// the UI animates. Observations are computed from the network model, never
// written by hand per scenario, so a changed model always changes the evidence.
import { hostById, lookup, openApp, trace } from './netsim.js';

// Which probes each role offers. Public: sent to the client as allowed actions.
export const ROLE_PROBES = {
  client: ['config', 'resolve', 'service'],
  resolver: ['config', 'resolve', 'reach'],
  router: ['config', 'reach'],
  device: ['config', 'reach'],
  server: ['config', 'reach', 'service'],
};

function name(model, id) {
  const h = hostById(model, id);
  return h ? h.label : id;
}

function describeHost(model, id) {
  const h = hostById(model, id);
  return h ? `${h.label} (${h.ifaces[0].ip})` : String(id);
}

function traceText(model, t, dstLabel) {
  if (t.ok) {
    const via = t.hops.slice(0, -1).map((hop) => name(model, hop.to));
    return via.length ? `reply from ${dstLabel} via ${via.join(', ')}` : `reply from ${dstLabel} on the local network`;
  }
  switch (t.reason) {
    case 'no-reply':
      return `no reply from ${dstLabel}`;
    case 'no-gateway':
      return `no reply: ${name(model, t.at)} has no default gateway set`;
    case 'gateway-off-link':
      return `no reply: the next hop configured on ${name(model, t.at)} is not on any of its local networks`;
    case 'gateway-no-reply': {
      const last = t.hops[t.hops.length - 1];
      return `no reply: the next hop ${typeof last.to === 'string' && !hostById(model, last.to) ? last.to : name(model, last.to)} did not answer`;
    }
    case 'not-forwarded':
      return `no reply: packets reached ${describeHost(model, t.at)} but it did not pass them on`;
    case 'no-route':
      return `no reply: ${name(model, t.at)} answered "destination network unreachable"`;
    default:
      return `no reply (${t.reason})`;
  }
}

function configText(model, h) {
  const parts = [];
  parts.push(`addresses: ${h.ifaces.map((i) => `${i.ip}/${i.prefix}`).join(', ')}`);
  if (h.role === 'client' || h.role === 'server' || h.role === 'device' || h.role === 'resolver') {
    parts.push(`default gateway: ${h.gateway || 'not set'}`);
  }
  if (h.role === 'client') parts.push(`DNS resolver: ${h.dns || 'not set'}`);
  if (h.role === 'router' || h.role === 'device') {
    parts.push(`forwards traffic between networks: ${h.forwards ? 'yes' : 'no'}`);
  }
  if (h.role === 'router') {
    const routes = (h.routes || []).map((r) => `${r.net}/${r.prefix} via ${r.via}`);
    parts.push(`extra routes: ${routes.length ? routes.join('; ') : 'none'}`);
    if (h.gateway) parts.push(`upstream gateway: ${h.gateway}`);
  }
  if (h.dnsServer) {
    const recs = Object.entries(h.dnsServer.records)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([n, ip]) => `${n} → ${ip}`);
    parts.push(`DNS service: ${h.dnsServer.running ? 'running' : 'stopped'}`);
    parts.push(`records: ${recs.length ? recs.join('; ') : 'none'}`);
  }
  for (const s of h.services || []) {
    parts.push(`app "${s.name}": ${s.running ? 'running' : 'stopped'}, listening on port ${s.listenPort}`);
  }
  return `${h.label}: ${parts.join(' · ')}`;
}

export function runProbe(model, targetId, probe) {
  const h = hostById(model, targetId);
  if (!h) throw new Error('unknown target');
  if (!ROLE_PROBES[h.role].includes(probe)) throw new Error('probe not allowed on this node');
  const app = model.app;
  if (probe === 'config') return { observation: configText(model, h), hops: [] };

  if (probe === 'reach') {
    const t = trace(model, model.clientId, h.ifaces[0].ip);
    return { observation: `Ping ${describeHost(model, h.id)}: ${traceText(model, t, h.label)}`, hops: t.hops, ok: t.ok };
  }

  if (probe === 'resolve') {
    const direct = h.role === 'resolver';
    const r = lookup(model, app.name, direct ? h.id : null);
    const how = direct ? `asked ${describeHost(model, h.id)} directly` : `using the laptop's resolver ${r.resolverIp || '(none)'}`;
    let result;
    if (r.ok) result = `answer ${r.address}`;
    else if (r.kind === 'nxdomain') result = 'no such name (NXDOMAIN)';
    else if (r.kind === 'timeout') result = 'timed out: the resolver did not reply';
    else if (r.kind === 'refused') result = 'refused: no DNS service is answering there';
    else result = 'no resolver configured';
    return { observation: `Look up ${app.name}, ${how}: ${result}`, hops: r.path ? r.path.hops : [], ok: r.ok };
  }

  // probe === 'service'
  if (h.role === 'client') {
    const o = openApp(model, { name: app.name, port: app.port });
    const url = `https://${app.name}:${app.port}`;
    let result;
    if (o.ok) result = `the app answered (from ${o.address})`;
    else if (o.stage === 'name') result = 'failed before connecting: the name could not be looked up';
    else if (o.stage === 'network') result = `connection to ${o.address} timed out`;
    else result = `connection to ${o.address} was refused`;
    return { observation: `Open ${url}: ${result}`, hops: o.path ? o.path.hops : [], ok: o.ok };
  }
  const ip = h.ifaces[0].ip;
  // The app server is probed on the port clients use; other servers on their own port.
  const port = h.id === 'app' || !(h.services && h.services.length) ? app.port : h.services[0].listenPort;
  const o = openApp(model, { ip, port });
  let result;
  if (o.ok) result = `the app answered`;
  else if (o.stage === 'network') result = 'connection timed out';
  else result = 'connection refused';
  return { observation: `Open ${h.id === 'app' ? 'the app' : `the ${h.services[0]?.name || 'service'} service`} at ${ip} port ${port}: ${result}`, hops: o.path ? o.path.hops : [], ok: o.ok };
}
