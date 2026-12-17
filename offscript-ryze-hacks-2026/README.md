# OFFSCRIPT — learn with a coach, prove it without one

OFFSCRIPT is a browser-based network troubleshooting lab for beginner IT, networking and cybersecurity students. A student fixes a broken fictional campus network three times: alone (baseline), with a guarded coach (practice), and then alone again on a new network with the same kind of fault (transfer). The evidence map shows what the student did on their own, what the coach helped with, and which skill to revisit first.

![The landing page: a campus network on a dark stage under an amber lamp, with the line "Learn with a coach. Prove it without one." and one main button, "Try the lab".](docs/images/1-landing.jpg)

Built for **Ryze Hacks 2026**, Undergraduate division, **AI in Education** track.

**Demo video (2:47):** https://youtu.be/boobNKFAOAo

**Short on time?** Run `npm start`, open http://127.0.0.1:3000 and press **Take the two-minute tour**. One line at a time tells you what to do, and you can skip ahead at any point.

> Status: working prototype. Automated tests pass (see [docs/EVIDENCE.md](docs/EVIDENCE.md)). A scripted check plays whole sessions in real Chrome. It has **not** yet been tried by a person on other browsers or phones, deployed, or used by students. See [docs/STATUS.md](docs/STATUS.md).

## The problem

AI help can make practice look better than learning really is. In a 2025 PNAS study of nearly 1,000 high-school maths students, unrestricted GPT-4 access raised assisted practice grades by 48% but students did 17% worse once the AI was removed; a guarded tutor largely avoided that drop (Bastani et al., *Generative AI without guardrails can harm learning*, PNAS 2025, doi:10.1073/pnas.2422633122). That is evidence of a problem in one setting. It is not evidence that OFFSCRIPT works.

OFFSCRIPT's answer is to make the difference visible: practise with help, then show the skill without it, on a task the student has not seen.

## One session in four pictures

Screenshots of the running app. The scores come from a script that played this session, not from a student.

| | |
|---|---|
| ![Practice: the amber lamp points at one server while the coach suggests a check.](docs/images/2-practice.jpg) | ![After a working fix: blue light runs from the laptop through the router to the app, beside a score of 100 with a reason for every part.](docs/images/3-repaired.jpg) |
| **Practice.** The coach's lamp points at a device. It never has the answer. | **The fix works**, so light reaches the app. Every point comes with a reason. |
| ![The Independence Switch: the coach is off and a new network stands in the dark.](docs/images/4-switch.jpg) | ![The evidence map: baseline 40, practice 100, transfer 85, with the skills shown alone lit in blue.](docs/images/5-evidence-map.jpg) |
| **The Independence Switch.** The coach goes off and the network is new. | **The evidence map.** Blue was done alone, amber with the coach. |

## What it does

- **A real, deterministic simulator.** Every observation (ping, DNS lookup, opening the app, reading a configuration) is computed from a model of the network. Change the model and the evidence changes. Nothing touches a real network: names end in `.test`, addresses come from documentation ranges (RFC 5737).
- **Three fault families, each with three variants:** name resolution (missing record, wrong resolver, stale record), default gateway and routing (unused gateway address, gateway that does not forward, gateway with no route), and service availability (stopped app, app on the wrong port). Seeds change names, addresses and layout.
- **Server-side grading out of 100:** diagnosis 30, evidence 30 (three groups of 10), fix 25, prediction 15. The fix is graded by applying it to a copy of the network and checking the app opens. Parts you skip show as "not attempted", never a silent zero. Every point comes with a reason. No time penalty.
- **A guarded coach in practice only.** It gets public observations, the skill being practised, the hint tier and the allowed next checks. It never gets the answer key. Its output is checked on the server (links, injected instructions, naming the fault or the fix, unknown checks, extra fields); anything that fails is replaced by a built-in hint. Every hint carries its source: "AI coach" or "Built-in hint". The server refuses hints in baseline and transfer, and discards a hint that arrives after the student submitted.
- **The Independence Switch.** Before transfer the coach visibly switches off: its lamp goes out, the practice network sinks away and a new one rises in the dark. "Your turn — new scenario, same underlying skill".
- **A 3D stage where light is evidence.** The network stands on a dark stage. Blue light marks what the student proved with a check, amber is the coach, red is where a check stopped. A device lights only when a check really reached it. A flat diagram with the same controls is always available. See [docs/DESIGN.md](docs/DESIGN.md).
- **Evidence map.** Baseline, practice and transfer scores (B, P, T), the signed changes T − B and P − T, a skill graph with prerequisites and a table version, every attempt with its reasons, and the first skill to revisit. Downloadable as JSON.

## How it differs from what exists

Network simulators, AI tutors and transfer tests all exist already. We did not invent any of them, and this is a short comparison, not a full search.

| Tool | What it already does well | What OFFSCRIPT adds |
|---|---|---|
| [Cisco Packet Tracer](https://tutorials.ptnetacad.net/help/default/activityWizard.htm) | A far richer simulator, with instructor-built activities checked against an answer network | The same skill measured before, with and after AI help, with the three kept apart |
| [Khanmigo](https://www.khanmigo.ai/) | Guides learners with questions instead of answers. Khan Academy also [studies](https://blog.khanacademy.org/learning-in-the-open-what-ai-is-and-isnt-changing/) whether students can do the next problem alone | Shows that result to the student, in the same session, as evidence for each skill |
| [NetPilot](https://netpilot.io/ccna-practice-lab) | An AI tutor that builds networking labs, finds the fault and explains the fix | The coach does not find the fault for you, and it switches off before the score that counts |

## Quickstart

Needs Node.js 20 or newer. No dependencies to install.

```
cd offscript-ryze-hacks-2026
npm start            # http://127.0.0.1:3000
npm test             # 61 tests, node:test
npm run eval:tutor   # offline coach safety evaluation
```

Two more checks need tools that are not project dependencies. The second one uses the Chrome you already have and takes about eight minutes:

```
npm install --no-save jsdom playwright-core
npm run ui:smoke     # whole session in a simulated page
npm run ui:browser   # layout, keyboard, contrast and speed in real Chrome
```

### Optional: switch on the AI coach

Without these settings the built-in coach is used, and the app is fully usable.

```
npm install @anthropic-ai/sdk
export ANTHROPIC_API_KEY=...          # server side only, never committed
export OFFSCRIPT_TUTOR_MODEL=...      # the model id you want, for example claude-opus-5-5
npm start
```

`npm run coach:connection` checks the whole path through the official SDK against a stand-in on your own machine, so it needs no key and costs nothing. `npm run eval:tutor -- --live` tries real hints, and uses paid credit.

All settings are listed, without values, in [.env.example](.env.example). Deployment notes are in [docs/DEPLOY.md](docs/DEPLOY.md).

## How it works

```
browser (public/)  ──JSON over same-origin fetch──▶  node:http server (src/server)
   lab, coach panel,                                  │ cookie session, CSRF check,
   evidence map, 3D stage                             │ strict schemas, rate limits
                                                      ▼
                                   session state machine (src/core/session.js)
                                   baseline ▸ practice ▸ transfer ▸ review
                                      │            │
                     scenario generator + simulator   guarded coach (src/tutor)
                     scoring, metrics, skill graph    built-in hints ⇄ optional AI provider
```

More detail: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md). Scenario design and simplifications: [docs/SCENARIOS.md](docs/SCENARIOS.md).

## Accessibility

Every action has a keyboard-reachable button, including a device list that replaces the diagram. Status changes are announced through a live region. Colour is never the only signal (every state has a text label). Targets are at least 44 px. Display settings: larger text, high contrast, reduced motion (the system setting is also respected), a flat diagram instead of the 3D stage, and the normal pointer instead of the lens. The skill graph has a table alternative. A script checked text contrast, target size and a keyboard-only attempt in Chrome ([docs/EVIDENCE.md](docs/EVIDENCE.md)); no formal accessibility audit or screen-reader test has been done yet.

## Privacy

No accounts, names or emails. A session is held in server memory, linked to one HttpOnly cookie, and ends after 7 days, on server restart, or when the student deletes it. Only display preferences are kept in the browser. If the AI coach is on, the hint request sends the scenario's public observations and the student's optional question to the AI provider.

## Limitations (short)

Fictional, simplified networks; one learner, one session, no control group, so score differences are descriptive and do not show cause. Variant equivalence is designed, not measured. The app cannot stop a student using another AI in another tab. Sessions are in memory, so one server instance only. Full list: [docs/LIMITATIONS.md](docs/LIMITATIONS.md).

## AI usage disclosure

- **Development:** The code, visual design, 3D shapes and documentation in this folder were written with Claude Code (Anthropic's coding agent), working from the team's written specification. The 3D shapes are drawn by code; no image or 3D generation tool was used. The team is responsible for reviewing and understanding it before submission.
- **In the product:** The optional coach calls an Anthropic model through the official SDK, with the model chosen by the `OFFSCRIPT_TUTOR_MODEL` setting. The coach never grades: grading is deterministic code. With no provider configured, the built-in (non-AI) coach is used.
- **Demo video:** Recorded, captioned and edited with Claude Code from a scripted run of the real app in a headless browser. It is silent (captions only, no voice), parts are sped up with on-screen labels, and the coach shown is the built-in one, not an AI model.

## Credits

Two fonts are bundled in `public/fonts/`, both under the SIL Open Font License 1.1 with the licence texts beside them: Archivo and Courier Prime. No third-party code, images, 3D models or libraries are bundled. Optional, installed by you: `@anthropic-ai/sdk` (AI coach), `jsdom` and `playwright-core` (checks only). Research cited above belongs to its authors.

## Documents

| Document | What it is for |
|---|---|
| [docs/STATUS.md](docs/STATUS.md) | What is done, what is not, what is left for the team |
| [docs/DESIGN.md](docs/DESIGN.md) | The visual identity: the idea, colours, type, motion, 3D stage, and how to extend it |
| [docs/TESTING_SHEET.md](docs/TESTING_SHEET.md) | Manual test checklist for the teammate who tests |
| [docs/EVIDENCE.md](docs/EVIDENCE.md) | Exact commands and recorded results |
| [docs/DEMO_SCRIPT.md](docs/DEMO_SCRIPT.md) | What the [demo video](https://youtu.be/boobNKFAOAo) shows, and a live demo in two minutes |
| [docs/SUBMISSION.md](docs/SUBMISSION.md) | Devpost draft and submission checklist |
| [docs/JUDGING_MATRIX.md](docs/JUDGING_MATRIX.md) | Rubric criterion to artefact |
| [docs/PILOT.md](docs/PILOT.md) | Optional small student pilot protocol |
| [SECURITY.md](SECURITY.md) | Security design and reporting |
