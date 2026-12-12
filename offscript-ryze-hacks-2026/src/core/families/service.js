// Service family: tell "the host is down" apart from "the app on it is not answering".
import { CAMPUSES, LOCAL_NETS, REMOTE_NETS, addr, host, router, buildModel, offsets, laptopLabel } from './common.js';

const SKILLS = { G1: 'host-vs-service', G2: 'host-vs-service', G3: 'service-diagnosis' };

function setup(rng, local, remote, words, serverWord) {
  const campus = rng.pick(CAMPUSES);
  const word = rng.pick(words);
  const appName = `${word}.${campus}.test`;
  const [o1, o2, o3] = offsets(rng, 3);
  const ip = { gw: addr(local, 1), laptop: addr(local, o1), ns: addr(local, o2), rRemote: addr(remote, 1), server: addr(remote, o3) };
  const laptop = host('laptop', laptopLabel(rng), 'client', ip.laptop, { gateway: ip.gw, dns: ip.ns });
  const ns = host('dns', 'dns-a', 'resolver', ip.ns, { gateway: ip.gw, dnsServer: { running: true, records: { [appName]: ip.server } } });
  const r = router('rtr', 'site-router', [ip.gw, ip.rRemote]);
  const label = `${word}-${serverWord}`;
  return { campus, word, appName, ip, laptop, ns, r, label };
}

function decoys(s) {
  return [
    { key: 'dns-to-router', label: `Set the laptop's DNS resolver to ${s.ip.gw}`, apply: (m) => { m.hosts.laptop.dns = s.ip.gw; } },
    { key: 'gw-to-dns', label: `Set the laptop's default gateway to ${s.ip.ns}`, apply: (m) => { m.hosts.laptop.gateway = s.ip.ns; } },
  ];
}

export function baseline(rng) {
  const s = setup(rng, LOCAL_NETS[3], REMOTE_NETS[0], ['grades', 'portal', 'forum'], 'srv');
  const server = host('app', s.label, 'server', s.ip.server, { gateway: s.ip.rRemote, services: [{ name: s.word, listenPort: 443, running: false }] });
  const model = buildModel([s.laptop, s.ns, s.r, server], 'laptop', { name: s.appName, port: 443 });
  return {
    variantId: 'service-baseline-stopped',
    title: `${s.appName} refuses connections`,
    symptoms: [`After a maintenance window, https://${s.appName} shows "connection refused" on ${s.laptop.label}.`, `Other campus sites load normally.`],
    model,
    changes: [
      { key: 'start-app', label: `Start the ${s.word} app on ${server.label}`, apply: (m) => { m.hosts.app.services[0].running = true; } },
      { key: 'port-8443', label: `Change the ${s.word} app on ${server.label} to listen on port 8443`, apply: (m) => { m.hosts.app.services[0].listenPort = 8443; } },
      { key: 'record-to-router', label: `On dns-a, change ${s.appName} to ${s.ip.rRemote}`, apply: (m) => { m.hosts.dns.dnsServer.records[s.appName] = s.ip.rRemote; } },
      ...decoys(s),
    ],
    key: {
      diagnoses: ['svc-stopped'],
      validChanges: ['start-app'],
      prediction: 'service-answers',
      groups: [
        { id: 'G1', label: 'The server itself answers on the network', probes: [['app', 'reach']] },
        { id: 'G2', label: 'The app port refuses connections', probes: [['app', 'service'], ['laptop', 'service']] },
        { id: 'G3', label: 'The app is stopped on the server', probes: [['app', 'config']] },
      ],
      skills: SKILLS,
    },
  };
}

export function practice(rng) {
  const s = setup(rng, LOCAL_NETS[2], REMOTE_NETS[1], ['library', 'booking', 'helpdesk'], 'host');
  const server = host('app', s.label, 'server', s.ip.server, {
    gateway: s.ip.rRemote,
    services: [{ name: s.word, listenPort: 443, running: false }, { name: 'metrics', listenPort: 9100, running: true }],
  });
  const model = buildModel([s.laptop, s.ns, s.r, server], 'laptop', { name: s.appName, port: 443 });
  return {
    variantId: 'service-practice-stopped-new-host',
    title: `The new ${s.word} host is not serving pages`,
    symptoms: [`${server.label} was rebuilt last night and answers pings, the admins say.`, `https://${s.appName} still does not open from ${s.laptop.label}.`],
    model,
    changes: [
      { key: 'start-app', label: `Start the ${s.word} app on ${server.label}`, apply: (m) => { m.hosts.app.services[0].running = true; } },
      { key: 'restart-metrics', label: `Restart the metrics app on ${server.label}`, apply: (m) => { m.hosts.app.services[1].running = true; } },
      { key: 'port-9100', label: `Change the ${s.word} app on ${server.label} to listen on port 9100`, apply: (m) => { m.hosts.app.services[0].listenPort = 9100; } },
      ...decoys(s),
    ],
    key: {
      diagnoses: ['svc-stopped'],
      validChanges: ['start-app'],
      prediction: 'service-answers',
      groups: [
        { id: 'G1', label: 'The server itself answers on the network', probes: [['app', 'reach']] },
        { id: 'G2', label: 'The app port refuses connections', probes: [['app', 'service'], ['laptop', 'service']] },
        { id: 'G3', label: 'The app is stopped on the server', probes: [['app', 'config']] },
      ],
      skills: SKILLS,
    },
  };
}

export function transfer(rng) {
  const s = setup(rng, LOCAL_NETS[1], REMOTE_NETS[0], ['exams', 'research', 'events'], 'box');
  const wrongPort = rng.pick([8080, 8443, 8081]);
  const server = host('app', s.label, 'server', s.ip.server, { gateway: s.ip.rRemote, services: [{ name: s.word, listenPort: wrongPort, running: true }] });
  const model = buildModel([s.laptop, s.ns, s.r, server], 'laptop', { name: s.appName, port: 443 });
  return {
    variantId: 'service-transfer-wrong-port',
    title: `${s.appName} is up, the admins say, but nobody can open it`,
    symptoms: [`The ${s.word} app was updated this morning and the admins report it is "running".`, `${s.laptop.label} gets "connection refused" on https://${s.appName}.`],
    model,
    changes: [
      { key: 'port-443', label: `Change the ${s.word} app on ${server.label} to listen on port 443`, apply: (m) => { m.hosts.app.services[0].listenPort = 443; } },
      { key: 'start-app', label: `Start the ${s.word} app on ${server.label}`, apply: (m) => { m.hosts.app.services[0].running = true; } },
      { key: 'record-to-router', label: `On dns-a, change ${s.appName} to ${s.ip.rRemote}`, apply: (m) => { m.hosts.dns.dnsServer.records[s.appName] = s.ip.rRemote; } },
      ...decoys(s),
    ],
    key: {
      diagnoses: ['svc-wrong-port'],
      validChanges: ['port-443'],
      prediction: 'service-answers',
      groups: [
        { id: 'G1', label: 'The server itself answers on the network', probes: [['app', 'reach']] },
        { id: 'G2', label: 'The app port refuses connections', probes: [['app', 'service'], ['laptop', 'service']] },
        { id: 'G3', label: 'The app is running but listening on another port', probes: [['app', 'config']] },
      ],
      skills: SKILLS,
    },
  };
}
