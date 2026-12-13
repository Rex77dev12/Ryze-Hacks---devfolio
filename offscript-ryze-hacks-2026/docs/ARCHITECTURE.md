# Architecture

Zero-dependency Node.js (20+, ES modules) server with a vanilla JavaScript front end. No build step.

## Folders

| Path | Role |
|---|---|
| `src/core/netsim.js` | Network model and simulator: `trace` (hop-by-hop path with failure reasons), `lookup` (DNS), `openApp`, `goalMet` |
| `src/core/probes.js` | Turns a check on a device into a plain-language observation plus the hops the UI animates |
| `src/core/families/*.js` | Scenario templates: `dns`, `gateway`, `service`, each with `baseline`, `practice`, `transfer` |
| `src/core/scenario.js` | Builds a scenario from a template and a seed, and splits it into a public view and a private record |
| `src/core/scoring.js` | Server-side grading with reasons |
| `src/core/metrics.js` | B, P, T and the signed differences |
| `src/core/skills.js` | Skill graph (prerequisite edges), cycle check, per-attempt status |
| `src/core/session.js` | State machine, actions, submit, advance, public view, report |
| `src/tutor/` | Built-in coach, optional AI adapter, guard and output checks |
| `src/server/` | HTTP routes, security headers, cookie session, CSRF check, validation, rate limits, static files |
| `public/app.js` | The page: API calls, views, answer form, and the one stage shared by every view |
| `public/ui.js` | Small page pieces: elements, flat diagram, score bars, tables, skill graph |
| `public/model.js` | Pure functions that decide what is lit, where devices stand and what each state is called (unit tested) |
| `public/stage.js`, `public/gl.js` | 3D stage: what happens on it, and the WebGL2 renderer that draws it. Loaded only when needed |
| `public/cursor.js` | Lens cursor |
| `public/preview.json` | Landing page networks, recorded from the simulator by `scripts/record-preview.mjs` |
| `public/styles.css`, `public/fonts/` | Design tokens and layout; two bundled fonts |
| `tests/` | `node:test` suites |
| `scripts/` | Coach evaluation, UI smoke test, browser check, landing page recorder |

## Trust boundary

The browser receives only the public scenario: title, symptoms, devices with addresses and the checks each allows, edges for drawing, and the option lists. Change options have shuffled opaque ids (`c1`…`c5`). The network model, the answer key, the evidence groups and the change appliers stay in the server process. A test asserts that none of these appear in the public view.

## Front end

The page keeps one copy of the public session and redraws from it after every reply. It never grades, guesses a result or works out the fault.

```
server reply ─▶ app.js ─▶ model.js (what is proven?) ─▶ stage.js ─▶ gl.js     3D stage
                                                     └▶ ui.js plan()         flat diagram
```

- **Light follows evidence.** `litState` reads the `hops` in each reply. `afterSubmit` lights more only when the server says the fix works, and then only what every route to the app must use.
- **The 3D stage is optional.** Every control is an HTML button. If WebGL2 is missing, runs in software, fails or is lost mid-session, the flat diagram takes over and the session continues.
- **Security policy unchanged.** No inline script or style and nothing from another site. This is one reason the renderer is custom and not a library.
- **The two-minute tour** is a demo session (`demo: true`) with one line of guidance, worked out by `tourStep` in `model.js`, and a way to skip ahead. Skipping submits the scenario blank through the normal API. A blank attempt shows a dash, its skills count as not tested, and it is never compared.

Design reasons and extension points are in [DESIGN.md](DESIGN.md).

## Seeds

`seed = HMAC-SHA256(OFFSCRIPT_SECRET, sessionId | family | phase | retry)`, truncated to 32 bits. The client cannot choose a seed. A demo session (the tour) uses a fixed public key instead, so demo scenarios are the same for everyone and are labelled "demo scenario" in the UI. Scenario generation uses mulberry32 seeded from that value; it is for reproducibility, not security.

## Session state machine

```
baseline --submit--> (result) --advance--> practice --submit--> (result) --advance--> transfer --submit--> (result) --advance--> review
                                              ^          |
                                              +--retry---+   (up to 2 retries, each a new practice variant)
```

- Every mutation increases `revision`. Requests carry the revision they saw; a stale one gets 409.
- Every mutation carries a `requestId`; repeating one returns the stored reply instead of acting twice.
- Submitting locks the attempt: no more checks, no hints, no second submit.
- Hints: practice only, 3 per attempt, 8 per session. After the provider answers, the server checks that the session, revision, attempt and phase are unchanged; otherwise the hint is discarded.

## Grading

| Part | Points | How |
|---|---|---|
| Diagnosis | 30 | Chosen option is in the key |
| Evidence | 30 | Three groups (what works, what fails, why). A group is covered when a cited observation from this attempt matches one of its checks. Each observation supports at most one group (bipartite matching). Duplicates count once; observations from other scenarios are ignored |
| Fix | 25 | Apply the chosen changes (max 2) to a copy of the model and run `goalMet`. Fixed with only needed changes: 25. Fixed with an unneeded extra change: 15. Not fixed: 0 |
| Prediction | 15 | Chosen outcome equals the key |

A part left empty is `null` ("not attempted"). The total adds the scored parts.

## Coach

`requestHint` builds a request with: hint tier (1 concept, 2 compare observations, 3 suggest a check), the skill being practised (from the first evidence group not yet investigated), symptoms, devices, the last 12 observations, allowed next checks, the student's optional question (max 280 characters) and a style preference. It contains no answer key.

If an AI provider is configured and under the daily cap, its output must be a JSON object with exactly `hint`, `question`, `nextProbeId`, and must pass `checkOutput`: length limits, no links, no injected-instruction patterns, no giveaway phrasing, `nextProbeId` from the allowed list, no correct diagnosis label, no valid fix label or its parts, no target address next to an action verb. Otherwise the built-in hint is used and the reason is kept server-side. The server sets the source label, never the model.

The AI adapter (`src/tutor/remote.js`) uses the official SDK with structured JSON output, a timeout (default 8 s), one retry, and treats a refusal or a truncated reply as a failure.

## HTTP API

All mutations need `X-Requested-With: offscript`; if an `Origin` header is sent it must match the server's origin. Bodies are JSON, at most 16 KB, validated strictly (unknown fields rejected).

| Method and path | Purpose |
|---|---|
| `GET /health` | Liveness |
| `GET /api/config` | Coach mode and families |
| `POST /api/session` `{family?, demo?}` | Start (replaces the current session) |
| `GET /api/session` | Current public view |
| `POST /api/action` `{scenarioId, revision, requestId, action:{type:'probe', nodeId, probe} \| {type:'preview', changeId}}` | Run a check, or preview which settings a change edits (no grading) |
| `POST /api/hint` `{scenarioId, revision, requestId, question?, preference?}` | Coach hint |
| `POST /api/submit` `{scenarioId, revision, requestId, answer:{diagnosisId, evidence[], changeIds[], predictionId}}` | Grade |
| `POST /api/advance` `{revision, requestId, to}` | Next phase, or `retry` in practice |
| `GET /api/report` | Evidence map data |
| `DELETE /api/session` | Delete the session |

Errors: 400 malformed or invalid, 401 no session, 403 cross-site, 404, 405, 409 wrong phase or stale revision, 413 too large, 415 not JSON, 429 limits.
