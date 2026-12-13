# Evidence log

Recorded results only. Nothing here is estimated. Re-run the commands and replace a row if anything changes.

Environment for the rows below: Linux container, Node.js v22.23.5, recorded 12 December 2026 and re-run 13 December 2026 (IST) after the frontend redesign, from the `offscript-ryze-hacks-2026` folder, no network access needed.

## Automated checks

| Check | Command | Result |
|---|---|---|
| Unit, property and HTTP tests | `npm test` (runs `node --test tests/*.test.js`) | 46 tests, 46 pass, 0 fail, about 0.4 s |
| Coach safety evaluation (offline) | `npm run eval:tutor` | 540 built-in hints checked, 0 failed the safety check. 1,920 deliberately bad model outputs tried, 0 wrongly accepted. Exit code 0 |
| UI smoke test (jsdom driving the real server) | `npm install --no-save jsdom` then `npm run ui:smoke` | 17 of 17 checks passed (list below) |
| Full run in headless Chrome | `npm install --no-save @sparticuz/chromium@131 puppeteer-core@23` then `npm run browser:check` | 22 of 22 checks passed (13 December). Environment: HeadlessChrome 131 on Linux, software graphics. Three runs: desktop 1440×900, phone 390×844, reduced motion 1280×800. Each run: 3D view shown, baseline, practice (with a hint) and transfer scored 100, switch shows coach off, no sideways scrolling, no console errors. Desktop run also checked that Tab and Enter select a device and keep focus on it |
| Static files and health | `npm start`, then requests with curl | `/` 200 text/html, `/app.js` 200, `/styles.css` 200, `/favicon.svg` 200, `/js/scene.js`, `/js/layout.js`, `/js/cursor.js` 200, `/nope` 404, `/health` `{"ok":true}`. Security headers and cookie flags present |

### What the 46 tests cover

1. Public scenario never contains the answer key, model internals or change keys
2. Change option order does not reveal the valid change
3. A perfect answer scores 100; a wrong answer scores 0 with reasons
4. Evidence: duplicates count once, foreign receipts are ignored, one receipt supports one group
5. Fix scoring: needed change 25, needed plus harmless extra 15, needed plus harmful extra 0
6. State machine: order, guards, revisions and no change after submit
7. Baseline, practice and transfer are different variants on different networks
8. Demo sessions are reproducible; normal sessions differ
9. Preview shows config differences without grading
10. Metrics keep nulls and negative differences
11. Skill graph is acyclic and cycles are rejected
12. Evidence map points at the earliest skill that needs practice
13–30. For each of the 9 family and phase pairs: the scenario is broken at the start, fixed by the valid change and not by any decoy (40 seeds each); key and evidence groups are consistent
31. Same seed gives the same scenario; different seeds vary
32. Full flow over HTTP: baseline, practice with a hint, transfer, review
33. Missing session 401, wrong phase 409, malformed 400, unknown fields 400, CSRF 403
34. A repeated request id makes a double click idempotent
35. Sessions are isolated and deletion removes them
36. Rate limits answer 429
37. Static files are served and path traversal is refused
38. No hints in baseline or transfer, and none after submit
39. The request sent to a model contains no answer key
40. Valid AI output is labelled "AI coach"; tiers rise and caps hold
41. Bad AI output falls back to the built-in coach
42. Output that names the fix or the diagnosis is rejected
43. A hint that arrives after the learner submitted is discarded
44. The daily AI cap switches to built-in hints
45. Remote adapter: parses JSON text, treats refusal and truncation as failures
46. Built-in tier 3 hint suggests an allowed check

### UI smoke checks (17)

Landing renders; baseline shows coach off; no coach panel outside practice; three observations cited and scored 100 in each of baseline, practice and transfer; practice shows the coach panel; the hint is labelled with its source; the Independence Switch shows before transfer; B, P and T are 100; skill statuses are shown as text; the skill table alternative is present; the session is deleted on the server.

The smoke test plays a perfect run with the built-in coach. jsdom does not lay out or paint, so it says nothing about how the page looks. jsdom has no WebGL, so the smoke test covers the flat-diagram fallback.

### Headless Chrome check

`scripts/browser-check.mjs` starts the server, drives a real Chrome engine through a full dns run, and saves screenshots. It answers using the server's answer key, so it checks that the screens work, not that a student can solve them. Headless Chrome with software graphics is not the same as a person using a real browser.

## Not yet done (no results exist)

| Check | Who | Result |
|---|---|---|
| Real browser check by a person (desktop and phone, including Safari or Firefox) | Teammate, using [TESTING_SHEET.md](TESTING_SHEET.md) | Not run. Only headless Chrome so far (row above) |
| Screen reader pass | Teammate | Not run |
| Live AI coach run with a real key | T (costs API credit) | Not run. `npm run eval:tutor -- --live` once a key is set |
| Deployed URL works in a private window | T | Not deployed |
| Student pilot | Optional, see [PILOT.md](PILOT.md) | Zero participants |

When a row is done, write the date, device or browser, and the plain result.
