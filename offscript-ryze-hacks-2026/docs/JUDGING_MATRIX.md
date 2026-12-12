# Judging matrix

Ryze Hacks 2026 rubric (100 marks) mapped to what a judge can check. "Gap" is what is still missing.

| Criterion (marks) | What judges can check | Gap |
|---|---|---|
| Innovation and Creativity (20) | Paired practice → transfer design with the Independence Switch; transfer uses a new network with the same fault type; evidence map separates unaided from coached work | No written comparison with existing tools yet (for example AI tutors and network simulators); add two or three honest sentences to the Devpost text |
| Impact and Relevance (25) | Cited study on AI help and learning; skill-level "revisit first" advice; no accounts or personal data | No student has used it. Say so, or run the optional [pilot](PILOT.md) |
| Technical Execution (25) | Deterministic simulator, server-side grading, private answer key, phase guards, AI adapter with checked output and fallback, 46 tests, coach evaluation, UI smoke test ([EVIDENCE.md](EVIDENCE.md)) | Not deployed. Live AI coach not run with a real key. Sessions are in memory (one server) |
| Design and User Experience (15) | Independence Switch screen, device list alternative to the diagram, display settings, text labels for all states, skill table | No real-browser, phone or screen-reader check yet ([TESTING_SHEET.md](TESTING_SHEET.md)) |
| Presentation and Demo (15) | [DEMO_SCRIPT.md](DEMO_SCRIPT.md), [SUBMISSION.md](SUBMISSION.md), README with limitations and AI disclosure | Video not recorded; demo link not live |

## Hard questions and honest answers

- **Is this just an AI tutor plus a network simulator?** The combination is the point: the same skill is measured before help, with help and after help on an unseen network, and the report keeps those apart.
- **Why trust the score?** The AI never grades. Code applies the student's fix to a copy of the network and checks whether the app opens.
- **What stops a student using another AI in another tab?** Nothing. The transfer score means "without this app's coach", not exam conditions.
- **Are the variants equally hard?** They are designed to be similar; this has not been measured.
- **Does the coach give away answers?** Its input has no answer key, and its output is screened; the offline check accepted none of 1,920 bad outputs. A live model has not been tested yet.
- **Can judges use it without an account?** Yes, there are no accounts. Demo mode gives fixed scenarios.
- **Can a screen-reader user finish?** Designed for it; not yet tested with a screen reader.
