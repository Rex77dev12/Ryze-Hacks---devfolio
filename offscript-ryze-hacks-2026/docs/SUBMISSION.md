# Devpost submission draft

Edit freely. Every bracketed item must be replaced or deleted before posting. Do not add claims the evidence log does not support.

**Title:** OFFSCRIPT — Learn with a coach. Prove it without one.

**Tagline:** A browser lab where students troubleshoot a simulated network with a guarded coach, then show the same skill alone on a network they have not seen.

**Track:** AI in Education (Undergraduate division). [Add Accessible Education or Design only if the live form allows it and the team agrees.]

## Inspiration

AI-assisted work and learning are not the same thing. A 2025 PNAS study of high-school maths students found unrestricted GPT-4 raised practice grades by 48% but students did 17% worse once the AI was removed, while a guarded tutor largely avoided that drop. We wanted a tool that gives students help and then shows, honestly, what they can do without it.

## What it does

A student fixes a broken fictional campus network three times. In baseline they work alone. In practice a coach gives tiered hints that never reveal the answer. Then the Independence Switch turns the coach off, and in transfer they fix a different network with the same kind of fault. Every observation (ping, name lookup, opening the app, reading a configuration) comes from a deterministic simulator. Answers are graded by code out of 100: diagnosis, evidence cited, the fix (applied to a copy of the network), and a prediction. The evidence map shows baseline, practice and transfer scores, the differences between them, a skill graph and the first skill to revisit.

The network stands on a dark 3D stage where light is evidence: blue marks what the student has proved, amber is the coach, and red is where a check stopped. When the coach leaves, its lamp goes out. It is not an AI detector, a proctor or a certification.

## How it differs

Network simulators, AI tutors and transfer tests already exist, and we did not invent them. Cisco Packet Tracer is a far richer simulator with auto-checked activities. Khanmigo guides learners with questions instead of answers, and Khan Academy studies whether students can do the next problem alone. NetPilot's AI tutor finds the fault in a networking lab and explains the fix. OFFSCRIPT puts three things in one short session: a coach that does not find the fault for you, a switch that turns it off, and a map that keeps what you did with help apart from what you did without it.

## How we built it

- Node.js 20+ with no runtime dependencies: `node:http` server, vanilla JavaScript front end, `node:test` tests.
- Seeded scenario generator over three fault families (name resolution, default gateway and routing, service availability), each with a baseline, practice and transfer variant. Fictional `.test` names and documentation-range addresses.
- Server-side grading with bipartite matching of cited evidence; the answer key never leaves the server.
- Guarded coach: the optional AI provider (Anthropic's API through the official SDK, model set by an environment setting) gets public observations and allowed next checks only. Its output is schema-checked and screened for links, injected instructions and giveaways; anything that fails becomes a built-in hint. We checked every one of those paths through the official SDK against a local stand-in server. Hints are refused outside practice and discarded if they arrive after a submit.
- A 3D stage drawn by our own small WebGL2 renderer: no library, model files or build step, and nothing loaded from other sites. It draws only when something changes, and a flat diagram with the same controls takes over when 3D is unavailable or not wanted.
- Accessibility: every device is a keyboard-reachable button, live-region announcements, text labels for every status, 44 px targets, larger text, high contrast and reduced motion, a table alternative for the skill graph.

## Challenges

- Keeping the answer key out of everything the browser or the model sees, including the order of the fix options.
- Making sure a hint that was requested in practice can never appear after the student moved on.
- Proving every scenario is actually broken at the start and fixed only by the right change: tested over 40 seeds per variant.

## Accomplishments

- 61 automated tests pass, a scripted check plays 18 full sessions in real Chrome at different sizes and settings, a UI smoke test drives a full run through the real server, and an offline coach evaluation tried 1,920 bad outputs and accepted none.
- [Add browser, phone and screen-reader results from the testing sheet, if done.]
- We have not tested it with students yet.

## What we learned

[The team's own words.]

## What's next

More subjects and fault families, measuring whether variants are equally hard, and a properly designed study of whether the transfer step helps learning last. Roadmap only.

## Built with

Node.js, JavaScript, WebGL2, HTML, CSS, SVG. Fonts: Archivo and Courier Prime (SIL Open Font License). Optional: Anthropic API (`@anthropic-ai/sdk`) for the coach. Testing only: jsdom, playwright-core.

## AI disclosure

We used Claude Code (Anthropic's coding agent) to write the code, visual design, tests and documentation from our written specification. No image or 3D generation tool was used; the 3D shapes are drawn by code. The demo video was recorded, captioned and edited with Claude Code from a scripted run of the real app; it is silent, with captions and no voice, and its sped-up parts are labelled. [Name any other AI tools the team used.] The team reviewed the work and can explain the simulator, scoring, phase guards, coach fallback and UI. In the product, the optional coach can call an Anthropic model when the server has an API key; no key was set for our tests or the demo video, so everything shown uses the built-in (non-AI) coach. Grading is deterministic code; the AI never grades.

## Links

- Demo: no hosted demo. Run it locally with Node 20+ and `npm start` (steps in the README), or watch the video.
- Code: https://github.com/Rex77dev12/Ryze-Hacks---devfolio (folder `offscript-ryze-hacks-2026`)
- Video: https://youtu.be/boobNKFAOAo (2:47)

---

# Release and submission checklist

- [ ] Every member eligible and registered on Ryze; RYZE ID saved privately; Devpost joined; all teammates listed.
- [ ] Work is new within the event dates; third-party code and assets credited; licence chosen; no secrets in code or history.
- [ ] At least two families work end to end in a real browser (testing sheet section A and B).
- [ ] Fresh install from the repo works; `npm test` passes; results in EVIDENCE.md are current.
- [x] The GitHub repository is public (17 December).
- [ ] Demo URL and repo link work in a private window with no sign-in.
- [ ] Video is 3:00 or less and plays signed out.
- [ ] README has a deployed demo link (optional: the rules accept a public repository link instead).
- [ ] Every placeholder in this draft replaced or deleted.
- [ ] No claims about effectiveness, uniqueness, accessibility or security beyond what was checked.
- [ ] Someone on the team can explain seeds, simulator, scoring, phase guards, coach fallback, UI and limitations without help.
- [ ] Rules and announcements re-checked; submitted before 18 December 2026, 1:15 PM IST; receipt confirmed; demo kept online during judging (18–23 December).
