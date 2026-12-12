// Gateway family: tell "local works, remote fails" apart and fix the first hop.
import { CAMPUSES, LOCAL_NETS, REMOTE_NETS, addr, host, router, buildModel, offsets, laptopLabel } from './common.js';

const SKILLS = { G1: 'local-vs-remote', G2: 'local-vs-remote', G3: 'gateway-routing' };

function names(rng, words) {
  const campus = rng.pick(CAMPUSES);
  const word = rng.pick(words);
  return { campus, appName: `${word}.${campus}.test`, word };
}

function resolverFor(id, ip, gw, records) {
  return host(id, 'dns-local', 'resolver', ip, { gateway: gw, dnsServer: { running: true, records } });
}

// Baseline: the laptop's gateway points at an address nobody uses.
export function baseline(rng) {
  const local = LOCAL_NETS[1];
  const remote = REMOTE_NETS[0];
  const n = names(rng, ['coursework', 'assignments', 'portal']);
  const [o1, o2, o3, o4, o5] = offsets(rng, 5);
  const ip = { gw: addr(local, 1), bogus: addr(local, 126), laptop: addr(local, o1), ns: addr(local, o2), files: addr(local, o3), rRemote: addr(remote, 1), server: addr(remote, o4), extra: addr(remote, o5) };
  const laptop = host('laptop', laptopLabel(rng), 'client', ip.laptop, { gateway: ip.bogus, dns: ip.ns });
  const ns = resolverFor('dns', ip.ns, ip.gw, { [n.appName]: ip.server, [`files.${n.campus}.test`]: ip.files });
  const files = host('files', 'files-01', 'server', ip.files, { gateway: ip.gw, services: [{ name: 'files', listenPort: 445, running: true }] });
  const r = router('rtr', 'lab-router', [ip.gw, ip.rRemote]);
  const server = host('app', `${n.word}-srv`, 'server', ip.server, { gateway: ip.rRemote, services: [{ name: n.word, listenPort: 443, running: true }] });
  const model = buildModel([laptop, ns, files, r, server], 'laptop', { name: n.appName, port: 443 });
  return {
    variantId: 'gateway-baseline-unused-address',
    title: `Only campus-wide services fail from ${laptop.label}`,
    symptoms: [
      `${laptop.label} can print and open the local file share, but https://${n.appName} never loads.`,
      `The laptop's network settings were typed in by hand yesterday.`,
    ],
    model,
    changes: [
      { key: 'gw-to-router', label: `Set the laptop's default gateway to ${ip.gw}`, apply: (m) => { m.hosts.laptop.gateway = ip.gw; } },
      { key: 'gw-to-files', label: `Set the laptop's default gateway to ${ip.files}`, apply: (m) => { m.hosts.laptop.gateway = ip.files; } },
      { key: 'dns-to-router', label: `Set the laptop's DNS resolver to ${ip.gw}`, apply: (m) => { m.hosts.laptop.dns = ip.gw; } },
      { key: 'route-on-router', label: `On lab-router, add a route ${remote}/25 via ${ip.extra}`, apply: (m) => { m.hosts.rtr.routes.push({ net: remote, prefix: 25, via: ip.extra }); } },
      { key: 'restart-app', label: `Restart the app on ${server.label}`, apply: (m) => { m.hosts.app.services[0].running = true; } },
    ],
    key: {
      diagnoses: ['gw-unreachable'],
      validChanges: ['gw-to-router'],
      prediction: 'remote-restored',
      groups: [
        { id: 'G1', label: 'Hosts on the local network answer', probes: [['files', 'reach'], ['dns', 'reach'], ['dns', 'resolve'], ['files', 'service']] },
        { id: 'G2', label: 'The remote app cannot be reached', probes: [['app', 'reach'], ['app', 'service'], ['laptop', 'service']] },
        { id: 'G3', label: "The laptop's gateway does not match the router's address", probes: [['laptop', 'config'], ['rtr', 'config']] },
      ],
      skills: SKILLS,
    },
  };
}

// Practice: the gateway is a real device (a printer) that does not forward.
export function practice(rng) {
  const local = LOCAL_NETS[3];
  const remote = REMOTE_NETS[1];
  const n = names(rng, ['library', 'timetable', 'learn']);
  const [o1, o2, o3, o4, o5] = offsets(rng, 5);
  const ip = { gw: addr(local, 1), laptop: addr(local, o1), ns: addr(local, o2), printer: addr(local, o3), files: addr(local, o5), rRemote: addr(remote, 1), server: addr(remote, o4) };
  const laptop = host('laptop', laptopLabel(rng), 'client', ip.laptop, { gateway: ip.printer, dns: ip.ns });
  const ns = resolverFor('dns', ip.ns, ip.gw, { [n.appName]: ip.server });
  const printer = host('printer', 'printer-2f', 'device', ip.printer, { gateway: ip.gw });
  const files = host('files', 'share-02', 'server', ip.files, { gateway: ip.gw, services: [{ name: 'share', listenPort: 445, running: true }] });
  const r = router('rtr', 'floor-router', [ip.gw, ip.rRemote]);
  const server = host('app', `${n.word}-web`, 'server', ip.server, { gateway: ip.rRemote, services: [{ name: n.word, listenPort: 443, running: true }] });
  const model = buildModel([laptop, ns, printer, files, r, server], 'laptop', { name: n.appName, port: 443 });
  return {
    variantId: 'gateway-practice-not-a-router',
    title: `Remote services fail from a new lab desk`,
    symptoms: [
      `${laptop.label} was set up by copying settings from a sticky note.`,
      `Local devices answer, but https://${n.appName} does not.`,
    ],
    model,
    changes: [
      { key: 'gw-to-router', label: `Set the laptop's default gateway to ${ip.gw}`, apply: (m) => { m.hosts.laptop.gateway = ip.gw; } },
      { key: 'gw-to-dns', label: `Set the laptop's default gateway to ${ip.ns}`, apply: (m) => { m.hosts.laptop.gateway = ip.ns; } },
      { key: 'gw-to-server', label: `Set the laptop's default gateway to ${ip.server}`, apply: (m) => { m.hosts.laptop.gateway = ip.server; } },
      { key: 'dns-to-printer', label: `Set the laptop's DNS resolver to ${ip.printer}`, apply: (m) => { m.hosts.laptop.dns = ip.printer; } },
      { key: 'restart-app', label: `Restart the app on ${server.label}`, apply: (m) => { m.hosts.app.services[0].running = true; } },
    ],
    key: {
      diagnoses: ['gw-not-router'],
      validChanges: ['gw-to-router'],
      prediction: 'remote-restored',
      groups: [
        { id: 'G1', label: 'Hosts on the local network answer', probes: [['printer', 'reach'], ['files', 'reach'], ['dns', 'reach'], ['dns', 'resolve'], ['files', 'service']] },
        { id: 'G2', label: 'The remote app cannot be reached', probes: [['app', 'reach'], ['app', 'service'], ['laptop', 'service']] },
        { id: 'G3', label: "The laptop's gateway is a device that does not forward", probes: [['laptop', 'config'], ['printer', 'config']] },
      ],
      skills: SKILLS,
    },
  };
}

// Transfer: two routers; the laptop's one has no route to the remote network.
export function transfer(rng) {
  const local = LOCAL_NETS[0];
  const remote = REMOTE_NETS[1];
  const n = names(rng, ['research', 'exams', 'grades']);
  const [o1, o2, o4] = offsets(rng, 3);
  const ip = { r1: addr(local, 1), r2: addr(local, 126), laptop: addr(local, o1), ns: addr(local, o2), r2Remote: addr(remote, 1), server: addr(remote, o4), upstream: '203.0.113.1' };
  const laptop = host('laptop', laptopLabel(rng), 'client', ip.laptop, { gateway: ip.r1, dns: ip.ns });
  const ns = resolverFor('dns', ip.ns, ip.r1, { [n.appName]: ip.server });
  const r1 = router('r1', 'guest-router', [ip.r1, ip.upstream]);
  const r2 = router('r2', 'research-router', [ip.r2, ip.r2Remote]);
  const server = host('app', `${n.word}-hub`, 'server', ip.server, { gateway: ip.r2Remote, services: [{ name: n.word, listenPort: 443, running: true }] });
  const model = buildModel([laptop, ns, r1, r2, server], 'laptop', { name: n.appName, port: 443 });
  return {
    variantId: 'gateway-transfer-no-route',
    title: `A research app is unreachable from the guest network`,
    symptoms: [
      `${laptop.label} sits on a segment with two routers.`,
      `The laptop resolves https://${n.appName}, but the page never loads.`,
    ],
    model,
    changes: [
      { key: 'gw-to-r2', label: `Set the laptop's default gateway to ${ip.r2}`, apply: (m) => { m.hosts.laptop.gateway = ip.r2; } },
      { key: 'route-r1-via-r2', label: `On guest-router, add a route ${remote}/25 via ${ip.r2}`, apply: (m) => { m.hosts.r1.routes.push({ net: remote, prefix: 25, via: ip.r2 }); } },
      { key: 'gw-to-server', label: `Set the laptop's default gateway to ${ip.server}`, apply: (m) => { m.hosts.laptop.gateway = ip.server; } },
      { key: 'gw-to-dns', label: `Set the laptop's default gateway to ${ip.ns}`, apply: (m) => { m.hosts.laptop.gateway = ip.ns; } },
      { key: 'restart-app', label: `Restart the app on ${server.label}`, apply: (m) => { m.hosts.app.services[0].running = true; } },
    ],
    key: {
      diagnoses: ['gw-no-route'],
      validChanges: ['gw-to-r2', 'route-r1-via-r2'],
      prediction: 'remote-restored',
      groups: [
        { id: 'G1', label: 'Hosts on the local network answer', probes: [['dns', 'reach'], ['dns', 'resolve'], ['r2', 'reach'], ['r1', 'reach']] },
        { id: 'G2', label: 'The remote app cannot be reached', probes: [['app', 'reach'], ['app', 'service'], ['laptop', 'service']] },
        { id: 'G3', label: 'The two routers differ in which networks they reach', probes: [['r1', 'config'], ['r2', 'config'], ['laptop', 'config']] },
      ],
      skills: SKILLS,
    },
  };
}
