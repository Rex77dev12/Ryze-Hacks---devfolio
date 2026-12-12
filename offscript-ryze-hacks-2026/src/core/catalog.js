// Shared option catalogs shown to students. Every scenario shows the SAME
// diagnosis and prediction lists, so the options themselves never hint at the
// family's answer. Which option is correct lives only in the private key.

export const DIAGNOSES = [
  { id: 'dns-missing-record', label: 'The resolver the client uses has no record for the name' },
  { id: 'dns-wrong-resolver', label: 'The client is set to use a resolver that cannot answer' },
  { id: 'dns-stale-record', label: 'The resolver answers with an outdated address for the name' },
  { id: 'gw-unreachable', label: "The client's default gateway address does not belong to a working router" },
  { id: 'gw-not-router', label: "The client's default gateway is a device that does not forward traffic" },
  { id: 'gw-no-route', label: "The client's gateway has no route to the remote network" },
  { id: 'svc-stopped', label: 'The application service on the server is stopped' },
  { id: 'svc-wrong-port', label: 'The application listens on a different port than clients use' },
  { id: 'host-down', label: 'The server is powered off or disconnected' },
];

export const PREDICTIONS = [
  { id: 'name-works', label: 'The app opens by its name; nothing else changes' },
  { id: 'ip-only', label: 'The app opens by IP address, but its name still fails' },
  { id: 'remote-restored', label: 'Remote services become reachable and local services keep working' },
  { id: 'local-breaks', label: 'Remote services work, but local services stop working' },
  { id: 'service-answers', label: 'The app answers on its usual port without any network change' },
  { id: 'no-change', label: 'Nothing visible changes until the client restarts' },
];

export const PROBES = {
  config: { label: 'Read configuration', skills: ['evidence-based-troubleshooting'] },
  resolve: { label: 'Look up the app name', skills: ['address-vs-name'] },
  reach: { label: 'Ping from the student laptop', skills: ['local-vs-remote', 'host-vs-service'] },
  service: { label: 'Open the app', skills: ['host-vs-service'] },
};

export const FAMILIES = {
  dns: { id: 'dns', title: 'Name resolution (DNS)' },
  gateway: { id: 'gateway', title: 'Default gateway and routing' },
  service: { id: 'service', title: 'Service availability' },
};

export const FAMILY_ORDER = ['dns', 'gateway', 'service'];
export const PHASES = ['baseline', 'practice', 'transfer'];
