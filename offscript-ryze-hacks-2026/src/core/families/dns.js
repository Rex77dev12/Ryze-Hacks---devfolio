// DNS family: tell "the name is broken" apart from "the network is broken".
import { CAMPUSES, LOCAL_NETS, REMOTE_NETS, addr, host, router, buildModel, offsets, laptopLabel } from './common.js';

const SKILLS = { G1: 'address-vs-name', G2: 'address-vs-name', G3: 'dns-diagnosis' };

function base(rng, localNet, remoteNet, appWord) {
  const campus = rng.pick(CAMPUSES);
  const [o1, o2, o3, o4] = offsets(rng, 4);
  const appName = `${appWord}.${campus}.test`;
  return {
    campus,
    appName,
    ip: {
      gw: addr(localNet, 1),
      laptop: addr(localNet, o1),
      ns: addr(localNet, o2),
      ns2: addr(localNet, o3),
      rRemote: addr(remoteNet, 1),
      server: addr(remoteNet, o4),
      stale: addr(remoteNet, o4 + 3),
    },
  };
}

// Baseline: the resolver has no record for the portal; the server is fine.
export function baseline(rng) {
  const b = base(rng, LOCAL_NETS[0], REMOTE_NETS[0], rng.pick(['portal', 'courses', 'learn']));
  const { ip } = b;
  const laptop = host('laptop', laptopLabel(rng), 'client', ip.laptop, { gateway: ip.gw, dns: ip.ns });
  const ns = host('ns1', 'ns1', 'resolver', ip.ns, {
    gateway: ip.gw,
    dnsServer: { running: true, records: { [`mail.${b.campus}.test`]: ip.rRemote.replace(/\.1$/, '.9'), [`wiki.${b.campus}.test`]: ip.server.replace(/\.(\d+)$/, (m, d) => `.${Number(d) + 1}`) } },
  });
  const r = router('edge', 'edge-router', [ip.gw, ip.rRemote]);
  const server = host('app', `${b.appName.split('.')[0]}-srv`, 'server', ip.server, {
    gateway: ip.rRemote,
    services: [{ name: b.appName.split('.')[0], listenPort: 443, running: true }],
  });
  const model = buildModel([laptop, ns, r, server], 'laptop', { name: b.appName, port: 443 });
  return {
    variantId: 'dns-baseline-missing-record',
    title: `${b.appName} will not open`,
    symptoms: [
      `Students on ${laptop.label} report that https://${b.appName} fails to load.`,
      `IT says the ${server.label} server was not changed this week.`,
    ],
    model,
    changes: [
      { key: 'add-record', label: `On ns1, add a record ${b.appName} → ${ip.server}`, apply: (m) => { m.hosts.ns1.dnsServer.records[b.appName] = ip.server; } },
      { key: 'add-record-wrong', label: `On ns1, add a record ${b.appName} → ${ip.gw}`, apply: (m) => { m.hosts.ns1.dnsServer.records[b.appName] = ip.gw; } },
      { key: 'dns-to-router', label: `Set the laptop's DNS resolver to ${ip.gw}`, apply: (m) => { m.hosts.laptop.dns = ip.gw; } },
      { key: 'restart-app', label: `Restart the app on ${server.label}`, apply: (m) => { m.hosts.app.services[0].running = true; } },
      { key: 'gw-to-ns', label: `Set the laptop's default gateway to ${ip.ns}`, apply: (m) => { m.hosts.laptop.gateway = ip.ns; } },
    ],
    key: {
      diagnoses: ['dns-missing-record'],
      validChanges: ['add-record'],
      prediction: 'name-works',
      groups: [
        { id: 'G1', label: 'The app works when reached by address', probes: [['app', 'reach'], ['app', 'service']] },
        { id: 'G2', label: 'Opening the app by name fails at the lookup', probes: [['laptop', 'resolve'], ['laptop', 'service']] },
        { id: 'G3', label: 'The resolver has no record for the name', probes: [['ns1', 'config'], ['ns1', 'resolve']] },
      ],
      skills: SKILLS,
    },
  };
}

// Practice: the laptop still points at a retired resolver; a working one exists.
export function practice(rng) {
  const b = base(rng, LOCAL_NETS[1], REMOTE_NETS[1], rng.pick(['library', 'catalog', 'reserve']));
  const { ip } = b;
  const laptop = host('laptop', laptopLabel(rng), 'client', ip.laptop, { gateway: ip.gw, dns: ip.ns });
  const old = host('nsold', 'ns-old', 'resolver', ip.ns, { gateway: ip.gw, dnsServer: { running: false, records: { [b.appName]: ip.server } } });
  const neu = host('nsnew', 'ns-new', 'resolver', ip.ns2, { gateway: ip.gw, dnsServer: { running: true, records: { [b.appName]: ip.server, [`print.${b.campus}.test`]: ip.gw.replace(/\.(\d+)$/, '.40') } } });
  const r = router('edge', 'campus-router', [ip.gw, ip.rRemote]);
  const server = host('app', `${b.appName.split('.')[0]}-web`, 'server', ip.server, { gateway: ip.rRemote, services: [{ name: b.appName.split('.')[0], listenPort: 443, running: true }] });
  const model = buildModel([laptop, old, neu, r, server], 'laptop', { name: b.appName, port: 443 });
  return {
    variantId: 'dns-practice-wrong-resolver',
    title: `${b.appName} stopped loading after a network change`,
    symptoms: [
      `Since last night's resolver migration, ${laptop.label} cannot open https://${b.appName}.`,
      `Two resolvers are on the network: ns-old and ns-new.`,
    ],
    model,
    changes: [
      { key: 'dns-to-new', label: `Set the laptop's DNS resolver to ${ip.ns2}`, apply: (m) => { m.hosts.laptop.dns = ip.ns2; } },
      { key: 'record-on-old', label: `On ns-old, add a record ${b.appName} → ${ip.server}`, apply: (m) => { m.hosts.nsold.dnsServer.records[b.appName] = ip.server; } },
      { key: 'dns-to-server', label: `Set the laptop's DNS resolver to ${ip.server}`, apply: (m) => { m.hosts.laptop.dns = ip.server; } },
      { key: 'gw-to-new', label: `Set the laptop's default gateway to ${ip.ns2}`, apply: (m) => { m.hosts.laptop.gateway = ip.ns2; } },
      { key: 'restart-app', label: `Restart the app on ${server.label}`, apply: (m) => { m.hosts.app.services[0].running = true; } },
    ],
    key: {
      diagnoses: ['dns-wrong-resolver'],
      validChanges: ['dns-to-new'],
      prediction: 'name-works',
      groups: [
        { id: 'G1', label: 'The app works when reached by address', probes: [['app', 'reach'], ['app', 'service']] },
        { id: 'G2', label: "Lookups through the laptop's configured resolver fail", probes: [['laptop', 'resolve'], ['laptop', 'service'], ['nsold', 'resolve']] },
        { id: 'G3', label: 'Another resolver answers the name correctly', probes: [['nsnew', 'resolve'], ['nsnew', 'config']] },
      ],
      skills: SKILLS,
    },
  };
}

// Transfer: the resolver answers, but with the app's old address.
export function transfer(rng) {
  const b = base(rng, LOCAL_NETS[2], REMOTE_NETS[0], rng.pick(['labs', 'grades', 'submit']));
  const { ip } = b;
  const laptop = host('laptop', laptopLabel(rng), 'client', ip.laptop, { gateway: ip.gw, dns: ip.ns });
  const ns = host('resolver', 'campus-dns', 'resolver', ip.ns, { gateway: ip.gw, dnsServer: { running: true, records: { [b.appName]: ip.stale, [`id.${b.campus}.test`]: ip.rRemote.replace(/\.1$/, '.7') } } });
  const r = router('core', 'core-router', [ip.gw, ip.rRemote]);
  const server = host('app', `${b.appName.split('.')[0]}-node`, 'server', ip.server, { gateway: ip.rRemote, services: [{ name: b.appName.split('.')[0], listenPort: 443, running: true }] });
  const model = buildModel([laptop, ns, r, server], 'laptop', { name: b.appName, port: 443 });
  return {
    variantId: 'dns-transfer-stale-record',
    title: `${b.appName} times out after the server moved`,
    symptoms: [
      `The ${server.label} server was moved to new hardware this morning.`,
      `Since then https://${b.appName} spins and times out on ${laptop.label}.`,
    ],
    model,
    changes: [
      { key: 'update-record', label: `On campus-dns, change ${b.appName} to ${ip.server}`, apply: (m) => { m.hosts.resolver.dnsServer.records[b.appName] = ip.server; } },
      { key: 'record-to-router', label: `On campus-dns, change ${b.appName} to ${ip.rRemote}`, apply: (m) => { m.hosts.resolver.dnsServer.records[b.appName] = ip.rRemote; } },
      { key: 'dns-to-router', label: `Set the laptop's DNS resolver to ${ip.gw}`, apply: (m) => { m.hosts.laptop.dns = ip.gw; } },
      { key: 'restart-app', label: `Restart the app on ${server.label}`, apply: (m) => { m.hosts.app.services[0].running = true; } },
      { key: 'gw-to-resolver', label: `Set the laptop's default gateway to ${ip.ns}`, apply: (m) => { m.hosts.laptop.gateway = ip.ns; } },
    ],
    key: {
      diagnoses: ['dns-stale-record'],
      validChanges: ['update-record'],
      prediction: 'name-works',
      groups: [
        { id: 'G1', label: "The app works at the server's real address", probes: [['app', 'reach'], ['app', 'service']] },
        { id: 'G2', label: 'The name resolves, but opening it times out', probes: [['laptop', 'resolve'], ['resolver', 'resolve'], ['laptop', 'service']] },
        { id: 'G3', label: "The server's real address differs from the DNS answer", probes: [['app', 'config'], ['resolver', 'config']] },
      ],
      skills: SKILLS,
    },
  };
}
