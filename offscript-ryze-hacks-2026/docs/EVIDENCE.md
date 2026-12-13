# Evidence log

Recorded results only. Nothing here is estimated. Re-run the commands and replace a row if anything changes.

Environment for the rows below: Windows 11 laptop, AMD Radeon 740M graphics, Node.js v24.22.3, Chrome 159, recorded 13 December 2026 (IST), from the `offscript-ryze-hacks-2026` folder. The first version of the app was also run in a Linux container on Node.js v22.23.5.

## Automated checks

| Check | Command | Result |
|---|---|---|
| Unit, property and HTTP tests | `npm test` (runs `node --test tests/*.test.js`) | 61 tests, 61 pass, 0 fail, about 0.4 s |
| Coach safety evaluation (offline) | `npm run eval:tutor` | 540 built-in hints checked, 0 failed the safety check. 1,920 deliberately bad model outputs tried, 0 wrongly accepted. Exit code 0 |
| AI coach connection (official SDK 1.20.0 against a stand-in server on the same machine, no key) | `npm install --no-save @anthropic-ai/sdk` then `npm run coach:connection` | 6 of 6: a good reply is shown as "AI coach"; a giveaway, a refusal, a cut-off reply, an overloaded service and a hanging service all become "Built-in hint". This proves the connection, not the quality of a real model's hints |
| UI smoke test (jsdom driving the real server) | `npm install --no-save jsdom` then `npm run ui:smoke` | 17 of 17 checks passed (list below) |
| Browser check (a script playing whole sessions in real Chrome) | `npm install --no-save playwright-core` then `npm run ui:browser` | 302 of 302 checks passed, about 8 minutes (details below) |
| Static files and health | `npm start`, then requests with curl | `/`, every script, `/styles.css`, `/favicon.svg`, `/preview.json` and the main font 200; `/nope` 404; `/health` 200. Security headers present |

### What the 61 tests cover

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
13. An attempt handed in blank counts as not tested, never as failed
14–31. For each of the 9 family and phase pairs: the scenario is broken at the start, fixed by the valid change and not by any decoy (40 seeds each); key and evidence groups are consistent
32. Same seed gives the same scenario; different seeds vary
33. Full flow over HTTP: baseline, practice with a hint, transfer, review
34. Missing session 401, wrong phase 409, malformed 400, unknown fields 400, CSRF 403
35. A repeated request id makes a double click idempotent
36. Sessions are isolated and deletion removes them
37. Page files and API calls have separate limits
38. Rate limits answer 429
39. Static files are served and path traversal is refused
40. No hints in baseline or transfer, and none after submit
41. The request sent to a model contains no answer key
42. Valid AI output is labelled "AI coach"; tiers rise and caps hold
43. Bad AI output falls back to the built-in coach
44. Output that names the fix or the diagnosis is rejected
45. A hint that arrives after the learner submitted is discarded
46. The daily AI cap switches to built-in hints
47. Remote adapter: parses JSON text, treats refusal and truncation as failures
48. The AI coach asks for low effort, can leave that out, and reads past a model's thinking
49. Built-in tier 3 hint suggests an allowed check
50. Before any check, only the laptop is lit
51. A device is lit only when a check reached it
52. Reading settings is neither a success nor a failure
53. After a working fix, only devices and links the simulator really used are lit
54. A fix that does not work lights nothing and says so
55. Every state has words, not only a colour
56. The stage places every device and keeps them apart
57. The skill steps follow the skill graph
58. The landing page networks are a current recording of the simulator and hold no private data
59. The next-step line is about the controls, never about the network
60. Every tour line is different, stays in order and never hints at the fault
61. Small formatters

### UI smoke checks (17)

Landing renders; baseline shows coach off; no coach panel outside practice; three observations cited and scored 100 in each of baseline, practice and transfer; practice shows the coach panel; the hint is labelled with its source; the Independence Switch shows before transfer; B, P and T are 100; skill statuses are shown as text; the skill table alternative is present; the session is deleted on the server.

The smoke test plays a perfect run with the built-in coach. jsdom does not lay out or paint, so it says nothing about how the page looks.

### Browser check

| Part | What it covers |
|---|---|
| Layouts | 18 whole sessions: nine window sizes from 360 to 1920 px wide, flat diagram, no WebGL, large text, high contrast, reduced motion, and all three fault families. Each checks for sideways scroll, label collisions, targets under 44 px, the expected scores (65 and 100), the result in view, and console errors |
| Keyboard | One attempt from landing to result using keys only, with focus checked at each step |
| Failures | Graphics lost mid-scenario, server stopped, double click on submit, page reload, switching between 3D and flat, skipping ahead |
| Front page and tour | The front page has one main button; every step of the two-minute tour shows its own line; attempts that were skipped show a dash and are never compared |
| Contrast | 48 screens, 2,229 pieces of text at 1440 × 900, measured from pixels so text over the 3D stage counts. All reach 4.5:1, or 3:1 for large text. The same 48 screens were also measured at 1536 × 864, with the same result |
| Drawing and pointer | Nothing is drawn while the lab is idle; the lens never takes a click and leaves the normal cursor over text |

Phone and tablet sizes are simulated in desktop Chrome. This is not a test by a person, on a phone, or with a screen reader. Screenshots of the printed evidence map and of Windows high-contrast colours (emulated in Chrome) were also looked at; both are readable.

### Speed (same laptop, 1440 × 900)

| Measure | Result |
|---|---|
| Landing page load from the local server | 14 requests, 313 KB, first content after 0.4 to 0.7 s over several runs |
| Time between frames, landing page playing | median 7.0 ms, 95% under 7.1 ms, worst single frame 77 ms, during start-up |
| Time between frames, a check travelling | median 7.0 ms, 95% under 7.1 ms, worst 7.3 ms |
| Time between frames, pointer moving over the stage | median 7.0 ms, 95% under 7.1 ms, worst 7.2 ms |
| Draw calls in 2 s while idle | 0 |

The screen refreshes about every 7 ms, so these figures are limited by the display. Slower graphics and a real network have not been measured.

## Not yet done (no results exist)

| Check | Who | Result |
|---|---|---|
| Check by a person (desktop and phone) | Teammate, using [TESTING_SHEET.md](TESTING_SHEET.md) | Not run |
| Safari and Firefox | Teammate | Not run |
| Screen reader pass | Teammate | Not run |
| Live AI coach run with a real key | T (costs API credit) | Not run. `npm run eval:tutor -- --live` once a key is set |
| Deployed URL works in a private window | T | Not deployed |
| Student pilot | Optional, see [PILOT.md](PILOT.md) | Zero participants |

When a row is done, write the date, device or browser, and the plain result.
