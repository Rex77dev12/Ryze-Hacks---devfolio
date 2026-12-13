// Shared network layout, used by the 3D view and the 2D diagram so both put
// every device in the same place. Pure functions over the public scenario.
export function netOf(cidr) {
  const [ip] = cidr.split('/');
  const p = ip.split('.').map(Number);
  return `${p[0]}.${p[1]}.${p[2]}.${p[3] < 128 ? 0 : 128}/25`;
}

// Three columns: the learner's own network, routers, everything else.
// Coordinates are in a 660-wide diagram space; the 3D view rescales them.
export function layout(sc) {
  const client = sc.nodes.find((n) => n.id === sc.clientId);
  const home = netOf(client.addresses[0]);
  const cols = [[], [], []];
  for (const n of sc.nodes) {
    const nets = n.addresses.map(netOf);
    if (n.role === 'router') cols[1].push(n);
    else if (nets.includes(home)) cols[0].push(n);
    else cols[2].push(n);
  }
  cols[0].sort((a, b) => (a.id === sc.clientId ? -1 : b.id === sc.clientId ? 1 : 0));
  const W = 660;
  const rowH = 86;
  const H = Math.max(240, Math.max(...cols.map((c) => c.length)) * rowH + 70);
  const xs = [110, 330, 550];
  const pos = {};
  const col = {};
  cols.forEach((c, ci) => c.forEach((n, i) => {
    const top = (H - c.length * rowH) / 2 + rowH / 2 + 10;
    pos[n.id] = { x: xs[ci], y: top + i * rowH };
    col[n.id] = ci;
  }));
  const remoteNets = [...new Set(cols[2].flatMap((n) => n.addresses.map(netOf)))];
  return { W, H, xs, pos, col, home, remote: remoteNets.join(', '), counts: cols.map((c) => c.length) };
}
