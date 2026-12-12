# Scenarios

All networks are fictional. Addresses come from the documentation ranges 192.0.2.0/24, 198.51.100.0/24 and 203.0.113.0/24 (RFC 5737), split into /25 halves. Names end in `.test`. The simulator never opens a socket or runs a command.

## Families and variants

| Family | Baseline | Practice | Transfer (unseen) |
|---|---|---|---|
| Name resolution | Resolver has no record for the app | Laptop uses an old resolver whose DNS service is stopped | Resolver returns an outdated address |
| Gateway and routing | Laptop's gateway address is unused | Laptop's gateway is a printer that does not forward | Laptop's router has no route; a second router on the same segment does |
| Service availability | App stopped on the server | App stopped on a rebuilt server that runs another service | App running but listening on the wrong port |

Each variant has five candidate fixes: one or two that work and decoys that look reasonable. A test checks, for 40 seeds per variant, that the scenario starts broken, every valid fix makes the app open by name in the simulator, and no decoy does. Transfer uses a different fault from the same family, on a different subnet, with different names and addresses, so it tests the same underlying skill rather than recall.

## Checks

| Check | Where | What it shows |
|---|---|---|
| Read configuration | every device | addresses, gateway, DNS resolver, forwarding, routes, DNS records, app status and port |
| Look up the app name | laptop (its own resolver), resolvers (asked directly) | answer, no such name, timeout, or refused |
| Ping from the student laptop | resolvers, routers, devices, servers | reply, or where and why the path stopped |
| Open the app | laptop (by name), servers (by address) | answered, name failed, timed out, or refused |

## Simplifications

- One subnet per segment; any two hosts in the same subnet reach each other directly.
- Return traffic is assumed to take a working path.
- "The app answered" means it accepted a connection on the port, not full application health.
- No firewalls, NAT, VLANs, DHCP, caching, TTLs or timing.
- Variant equivalence (that baseline and transfer are equally hard) is a design intention, not a measured fact.
