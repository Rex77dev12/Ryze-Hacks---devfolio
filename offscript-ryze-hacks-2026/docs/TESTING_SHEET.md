# Testing sheet

For the teammate who tests. About 45 minutes. Write what you saw, not what you expected. Mark each line ✓, ✗ or "skipped", and add a note for every ✗.

## Setup

1. Install Node.js 20 or newer.
2. In `offscript-ryze-hacks-2026`, run `npm start` and open http://127.0.0.1:3000.
3. Note your browser, version, operating system and screen size at the top of your notes.

## A. One full run (dns family, using the tour)

| # | Do this | You should see | Result |
|---|---|---|---|
| A0 | On the landing page, switch the Coach light off and on | Off: the stage goes dark, then two checks light up only what they reach. On: an amber lamp lights everything | |
| A1 | Pick "Name resolution", press Take the two-minute tour | A line starting "Tour 1 of 5" says what to do; it changes as you go and never hints about the network. Baseline, "Coach off", a dark stage with the network on it. Only the laptop is lit. Each device is a button | |
| A2 | Before running checks | A line under "Your answer" says what to do next. It changes as you work and never hints about the network | |
| A3 | Pick a device, run two or three checks | Light travels along the path and stops where the check stopped. Each result appears under Evidence with a Cite box | |
| A4 | Press Submit answer with nothing filled in | A confirm step; parts you skipped show "not attempted", not a hidden zero | |
| A5 | Go to practice | The coach panel appears | |
| A6 | Press Ask for a hint three times. If a hint suggests a check, the lamp should swing to that device | Hints get more specific; each says "Built-in hint" (or "AI coach" if a key is set); the count goes down | |
| A7 | Choose a fix and press Preview settings | A before and after of the setting, no score | |
| A8 | Submit a correct answer | Score with a reason for every point. Light runs to the app; devices the fix does not prove stay dark | |
| A9 | Switch the coach off and go to transfer | The lamp goes out, the old network sinks, a new one rises. "Your turn — new scenario, same underlying skill" and no coach panel | |
| A10 | Finish transfer, open the evidence map | B, P, T, the signed T − B and P − T, skill graph, table, every attempt | |
| A11 | Download JSON | A file that opens and matches the screen | |
| A12 | Delete my session | "Session deleted." Reloading starts fresh | |

## B. Other families and paths

| # | Do this | Result |
|---|---|---|
| B1 | Full run on "Default gateway and routing" | |
| B2 | Full run on "Service availability" | |
| B3 | In practice, submit a wrong answer, then use "Practise again on a new variant" | |
| B4 | Get a skill marked "needs practice", check that "Revisit first" names it and the practise-again button works | |
| B5 | Start two sessions with Try the lab: are the networks different? | |
| B6 | Take the tour twice: are the networks the same? | |
| B7 | In the tour, use "Skip to practice" and "Skip to the switch" ("Skip" on a phone). The evidence map should show a dash, say "handed in blank" and show no difference for those attempts | |
| B8 | At the end of the tour, press "Try it for real": a normal session starts and the tour line is gone | |

## C. Keyboard only (unplug or ignore the mouse)

| # | Check | Result |
|---|---|---|
| C1 | Tab reaches every button, choice and field in a sensible order | |
| C2 | The focus outline is always visible | |
| C3 | A full run can be finished with keyboard only, using the device list instead of the diagram | |
| C4 | Nothing traps focus | |

## D. Display and motion

| # | Check | Result |
|---|---|---|
| D1 | Display → larger text: nothing overlaps or gets cut off | |
| D2 | Display → high contrast: all text readable | |
| D3 | Display → reduced motion, and the system "reduce motion" setting: no sliding or fading | |
| D4 | Browser zoom 200%: still usable | |
| D5 | Status is never shown by colour alone | |
| D6 | Display → Flat diagram: a full run works without the 3D stage | |
| D7 | Display → Pointer → System: your normal cursor comes back | |
| D8 | With the lens on: is it ever in the way, slow, or hard to aim? | |
| D9 | Does the stage move smoothly? Note your laptop model and whether it is on battery | |

## E. Phone

| # | Check | Result |
|---|---|---|
| E1 | Open on a phone (same Wi-Fi: run with `HOST=0.0.0.0 npm start` and use the laptop's address) | |
| E2 | Full run possible; buttons easy to tap; no sideways scrolling | |
| E3 | Turn the phone sideways and back during a scenario: nothing is lost | |

## F. Screen reader (NVDA, VoiceOver or TalkBack)

| # | Check | Result |
|---|---|---|
| F1 | Headings and buttons are announced with sensible names | |
| F2 | New observations and score changes are announced | |
| F3 | The skill table can be read and makes sense without the graph | |

## G. Errors and edge cases

| # | Check | Result |
|---|---|---|
| G1 | Stop the server mid-run, press a button: a friendly message, no crash | |
| G2 | Restart the server, press a button: "Your session has ended. Start the lab again." | |
| G3 | Double-click Submit: only one attempt is recorded | |
| G4 | Two browser tabs on one session: the older tab gets a clear message, not a wrong state | |

## H. AI coach (only if T sets a key; it costs money)

| # | Check | Result |
|---|---|---|
| H1 | Hints say "AI coach" | |
| H2 | No hint names the fix or the fault outright | |
| H3 | With a wrong key, hints fall back to "Built-in hint" and the lab keeps working | |

## Report back

Send T: your device list, every ✗ with what you saw, and two or three things that confused you. Do not fill in rows you did not do.
