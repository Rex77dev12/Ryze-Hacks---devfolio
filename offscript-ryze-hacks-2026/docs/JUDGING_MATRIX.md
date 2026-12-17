# Judging matrix

Ryze Hacks 2026 rubric (100 marks) mapped to what a judge can check. "Gap" is what is still missing.

| Criterion (marks) | What judges can check | Gap |
|---|---|---|
| Innovation and Creativity (20) | Paired practice → transfer design with the Independence Switch; transfer uses a new network with the same fault type; evidence map separates unaided from coached work; the 3D stage is driven by evidence, so a device lights only when a check reached it ([DESIGN.md](DESIGN.md)); a short comparison with existing tools ([README](../README.md#how-it-differs-from-what-exists)) | The comparison covers three tools. It is not a full search, and we claim no "first" |
| Impact and Relevance (25) | Cited study on AI help and learning; skill-level "revisit first" advice; no accounts or personal data | No student has used it. Say so, or run the optional [pilot](PILOT.md) |
| Technical Execution (25) | Deterministic simulator, server-side grading, private answer key, phase guards, AI adapter with checked output and fallback, tested through the official SDK against a local stand-in, custom WebGL2 stage with a full flat fallback and no runtime dependencies, 61 tests, coach evaluation, UI smoke test, browser check ([EVIDENCE.md](EVIDENCE.md)) | Not deployed. Live AI coach not run with a real key. Sessions are in memory (one server) |
| Design and User Experience (15) | One main button on the first screen and a guided two-minute tour; one visual idea used throughout (light is evidence), Independence Switch, every device a real button, flat diagram, display settings, text labels for all states, skill table; contrast, layout and keyboard use checked by script in Chrome | No check by a person, on a real phone or with a screen reader yet ([TESTING_SHEET.md](TESTING_SHEET.md)) |
| Presentation and Demo (15) | A 2:47 captioned video of one full session: the problem, the solution and how it works ([video](https://youtu.be/boobNKFAOAo), [what it shows](DEMO_SCRIPT.md)); [SUBMISSION.md](SUBMISSION.md), README with screenshots, limitations and AI disclosure | Video is silent, partly sped up and the 3D looks choppy in it; demo not hosted (public repository instead) |

## Hard questions and honest answers

- **Is this just an AI tutor plus a network simulator?** The combination is the point: the same skill is measured before help, with help and after help on an unseen network, and the report keeps those apart.
- **Why trust the score?** The AI never grades. Code applies the student's fix to a copy of the network and checks whether the app opens.
- **What stops a student using another AI in another tab?** Nothing. The transfer score means "without this app's coach", not exam conditions.
- **Are the variants equally hard?** They are designed to be similar; this has not been measured.
- **Does the coach give away answers?** Its input has no answer key, and its output is screened; the offline check accepted none of 1,920 bad outputs. Every fallback was also tested through the official SDK. A live model has not been tested yet.
- **Can judges use it without an account?** Yes, there are no accounts. The two-minute tour uses fixed scenarios and can skip ahead.
- **Is the 3D just decoration?** No. It shows the path each check took and where it stopped, using the simulator's own hops. The flat diagram shows the same facts for anyone who prefers it.
- **Can a screen-reader user finish?** Designed for it; not yet tested with a screen reader.
