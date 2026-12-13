# OFFSCRIPT — learn with a coach, prove it without one

OFFSCRIPT is a browser-based network troubleshooting lab for beginner IT, networking and cybersecurity students. A student fixes a broken fictional campus network three times: alone (baseline), with a guarded coach (practice), and then alone again on a new network with the same kind of fault (transfer). The evidence map shows what the student did on their own, what the coach helped with, and which skill to revisit first.

Built for **Ryze Hacks 2026**, Undergraduate division, **AI in Education** track.

> Status: working prototype. Automated tests and a headless Chrome run pass (see [docs/EVIDENCE.md](docs/EVIDENCE.md)). It has **not** yet been checked by a person in a real browser, deployed, or tried by students.

![Practice lab with the 3D network view and the coach on](docs/screenshots/practice-lab-3d.png) See [docs/STATUS.md](docs/STATUS.md).

## The problem

AI help can make practice look better than learning really is. In a 2025 PNAS study of nearly 1,000 high-school maths students, unrestricted GPT-4 access raised assisted practice grades by 48% but students did 17% worse once the AI was removed; a guarded tutor largely avoided that drop (Bastani et al., *Generative AI without guardrails can harm learning*, PNAS 2025, doi:10.1073/pnas.2422633122). That is evidence of a problem in one setting. It is not evidence that OFFSCRIPT works.

OFFSCRIPT's answer is to make the difference visible: practise with help, then show the skill without it, on a task the student has not seen.

## What it does

- **A real, deterministic simulator.** Every observation (ping, DNS lookup, opening the app, reading a configuration) is computed from a model of the network. Change the model and the evidence changes. Nothing touches a real network: names end in `.test`, addresses come from documentation ranges (RFC 5737).
- **Three fault families, each with three variants:** name resolution (missing record, wrong resolver, stale record), default gateway and routing (unused gateway address, gateway that does not forward, gateway with no route), and service availability (stopped app, app on the wrong port). Seeds change names, addresses and layout.
- **Server-side grading out of 100:** diagnosis 30, evidence 30 (three groups of 10), fix 25, prediction 15. The fix is graded by applying it to a copy of the network and checking the app opens. Parts you skip show as "not attempted", never a silent zero. Every point comes with a reason. No time penalty.
- **A guarded coach in practice only.** It gets public observations, the skill being practised, the hint tier and the allowed next checks. It never gets the answer key. Its output is checked on the server (links, injected instructions, naming the fault or the fix, unknown checks, extra fields); anything that fails is replaced by a built-in hint. Every hint carries its source: "AI coach" or "Built-in hint". The server refuses hints in baseline and transfer, and discards a hint that arrives after the student submitted.
- **The Independence Switch.** Before transfer the coach visibly switches off: "Your turn — new scenario, same underlying skill".
- **A 3D view of the same network.** Built in plain WebGL from the scenario data; each check traces its real path. A flat diagram and a device list are always available, and the view falls back to the flat diagram where WebGL is missing. Design notes: [docs/DESIGN.md](docs/DESIGN.md).
- **Evidence map.** Baseline, practice and transfer scores (B, P, T), the signed changes T − B and P − T, a skill graph with prerequisites and a table version, every attempt with its reasons, and the first skill to revisit. Downloadable as JSON.

## Quickstart

Needs Node.js 20 or newer. No dependencies to install.

```
cd offscript-ryze-hacks-2026
npm start            # http://127.0.0.1:3000
npm test             # 46 tests, node:test
npm run eval:tutor   # offline coach safety evaluation
```

The UI smoke test needs jsdom, which is not a project dependency:

```
npm install --no-save jsdom
npm run ui:smoke
```

The headless Chrome check (full run on desktop, phone size and reduced motion, with screenshots) needs two packages that are also not project dependencies:

```
npm install --no-save @sparticuz/chromium@131 puppeteer-core@23
npm run browser:check
```

### Optional: switch on the AI coach

Without these settings the built-in coach is used, and the app is fully usable.

```
npm install @anthropic-ai/sdk
export ANTHROPIC_API_KEY=...          # server side only, never committed
export OFFSCRIPT_TUTOR_MODEL=...      # the model id you want the coach to use
npm start
```

All settings are listed, without values, in [.env.example](.env.example). Deployment notes are in [docs/DEPLOY.md](docs/DEPLOY.md).

## How it works

```
browser (public/)  ──JSON over same-origin fetch──▶  node:http server (src/server)
   lab, coach panel,                                  │ cookie session, CSRF check,
   evidence map                                       │ strict schemas, rate limits
                                                      ▼
                                   session state machine (src/core/session.js)
                                   baseline ▸ practice ▸ transfer ▸ review
                                      │            │
                     scenario generator + simulator   guarded coach (src/tutor)
                     scoring, metrics, skill graph    built-in hints ⇄ optional AI provider
```

More detail: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md). Scenario design and simplifications: [docs/SCENARIOS.md](docs/SCENARIOS.md).

## Accessibility

Every action has a keyboard-reachable button, including a device list that replaces the diagram. Status changes are announced through a live region. Colour is never the only signal (every state has a text label). Targets are at least 44 px. Display settings: larger text, high contrast, reduced motion (the system setting is also respected), a flat network view instead of 3D, and an optional pointer accent that is off by default. The skill graph has a table alternative. These are design choices; no formal accessibility audit or screen-reader test has been done yet.

## Privacy

No accounts, names or emails. A session is held in server memory, linked to one HttpOnly cookie, and ends after 7 days, on server restart, or when the student deletes it. Only display preferences are kept in the browser. If the AI coach is on, the hint request sends the scenario's public observations and the student's optional question to the AI provider.

## Limitations (short)

Fictional, simplified networks; one learner, one session, no control group, so score differences are descriptive and do not show cause. Variant equivalence is designed, not measured. The app cannot stop a student using another AI in another tab. Sessions are in memory, so one server instance only. Full list: [docs/LIMITATIONS.md](docs/LIMITATIONS.md).

## AI usage disclosure

- **Development:** The code and documentation in this folder were written with Claude Code (Anthropic's coding agent), working from the team's written specification. The team is responsible for reviewing and understanding it before submission.
- **In the product:** The optional coach calls an Anthropic model through the official SDK, with the model chosen by the `OFFSCRIPT_TUTOR_MODEL` setting. The coach never grades: grading is deterministic code. With no provider configured, the built-in (non-AI) coach is used.

## Credits

No third-party code, fonts, images or libraries are bundled. Optional, installed by you: `@anthropic-ai/sdk` (AI coach), `jsdom` (UI smoke test only), and `@sparticuz/chromium` with `puppeteer-core` (headless Chrome check only). Research cited above belongs to its authors.

## Documents

| Document | What it is for |
|---|---|
| [docs/DESIGN.md](docs/DESIGN.md) | Visual design, colour meanings, the 3D view and motion |
| [docs/STATUS.md](docs/STATUS.md) | What is done, what is not, what is left for the team |
| [docs/TESTING_SHEET.md](docs/TESTING_SHEET.md) | Manual test checklist for the teammate who tests |
| [docs/EVIDENCE.md](docs/EVIDENCE.md) | Exact commands and recorded results |
| [docs/DEMO_SCRIPT.md](docs/DEMO_SCRIPT.md) | Three-minute video plan |
| [docs/SUBMISSION.md](docs/SUBMISSION.md) | Devpost draft and submission checklist |
| [docs/JUDGING_MATRIX.md](docs/JUDGING_MATRIX.md) | Rubric criterion to artefact |
| [docs/PILOT.md](docs/PILOT.md) | Optional small student pilot protocol |
| [SECURITY.md](SECURITY.md) | Security design and reporting |
