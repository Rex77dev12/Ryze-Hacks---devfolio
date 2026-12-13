# Status (13 December 2026)

## Done

- Simulator, seeded scenario generator, three fault families with three variants each.
- Server-side grading, metrics, skill graph with "revisit first".
- Session state machine with phase guards, retries in practice, idempotent requests, deletion.
- Guarded coach: built-in hints always available; optional AI provider behind server-side settings, with output checks, fallback, daily cap and late-hint discarding.
- HTTP server with cookie sessions, CSRF check, strict schemas, rate limits and security headers.
- Student UI: landing, lab, coach panel, answer form with preview, Independence Switch, evidence map with JSON download, print and delete; display settings.
- Frontend redesign "Signal Bench" (13 December): 3D network view built from the scenario data, with a flat diagram and the device list as alternatives; animated Independence Switch with a "what changed" list; optional pointer accent, off by default. See [DESIGN.md](DESIGN.md).
- Headless Chrome check of a full run on desktop, phone size and reduced motion, with screenshots.
- 46 automated tests, offline coach evaluation, UI smoke test. Results in [EVIDENCE.md](EVIDENCE.md).
- Documentation in this folder.

## Not done

- Checked only in headless Chrome. Not yet checked by a person in a real browser, on a real phone, in Safari or Firefox, or with a screen reader.
- AI coach not run with a real API key.
- Not deployed.
- No students have tried it.
- No licence file (the team chooses).

## Left for the team

| Who | What |
|---|---|
| Teammate | Work through [TESTING_SHEET.md](TESTING_SHEET.md) and send back every problem |
| T | Optional: set an API key and run `npm run eval:tutor -- --live` (uses paid API credit) |
| T | Deploy (see [DEPLOY.md](DEPLOY.md)) and add the URL to the README |
| T | Record the video ([DEMO_SCRIPT.md](DEMO_SCRIPT.md)) |
| T | Ryze registration and RYZE ID, team list, licence choice |
| T | Fill in and post the Devpost submission ([SUBMISSION.md](SUBMISSION.md)) before 18 December, 1:15 PM IST |
