# Status (17 December 2026)

## Done

- Simulator, seeded scenario generator, three fault families with three variants each.
- Server-side grading, metrics, skill graph with "revisit first".
- Session state machine with phase guards, retries in practice, idempotent requests, deletion.
- Guarded coach: built-in hints always available; optional AI provider behind server-side settings, with output checks, fallback, daily cap and late-hint discarding.
- HTTP server with cookie sessions, CSRF check, strict schemas, rate limits and security headers.
- Student UI: landing, lab, coach panel, answer form with preview, Independence Switch, evidence map with JSON download, print and delete; display settings.
- Visual redesign: 3D stage where light marks what a check has shown, full flat-diagram fallback, lens cursor, phone and tablet layouts. See [DESIGN.md](DESIGN.md).
- One front end: the first version and the redesign are merged. The landing page has one main button, "Try the lab". "Take the two-minute tour" replaces the old demo checkbox and guides a first-time visitor one line at a time.
- Skipped attempts show a dash, count as not tested and are never compared.
- Server changes with the merge: page files have their own request allowance, skills in a blank attempt count as not tested, and the AI coach asks for low effort so a hint is not cut short. Routes and requests did not change.
- AI coach connection checked through the official SDK against a local stand-in, including every fallback.
- A short comparison with existing tools in the [README](../README.md#how-it-differs-from-what-exists).
- 61 automated tests, offline coach evaluation, UI smoke test, and a scripted check in real Chrome. Results in [EVIDENCE.md](EVIDENCE.md).
- Demo video on YouTube: https://youtu.be/boobNKFAOAo. Recorded on 17 December: 2:47, full HD, silent with captions, a scripted run with labelled sped-up parts. See [DEMO_SCRIPT.md](DEMO_SCRIPT.md).
- GitHub repository made public on 17 December.
- Documentation in this folder.

## Not done

- Not tested by a person, on a real phone, in Safari or Firefox, or with a screen reader. Only a script in desktop Chrome has checked it.
- AI coach not run with a real API key.
- Not deployed.
- No students have tried it.
- No licence file (the team chooses).

## Left for the team

| Who | What |
|---|---|
| Teammate | Work through [TESTING_SHEET.md](TESTING_SHEET.md) and send back every problem |
| T | Optional: set an API key and run `npm run eval:tutor -- --live` (uses paid API credit) |
| T | Optional: deploy (see [DEPLOY.md](DEPLOY.md)) and add the URL to the README. The rules accept the public repository link instead |
| T | Ryze registration and RYZE ID, team list, licence choice |
| T | Fill in and post the Devpost submission ([SUBMISSION.md](SUBMISSION.md)) before 18 December, 1:15 PM IST |
