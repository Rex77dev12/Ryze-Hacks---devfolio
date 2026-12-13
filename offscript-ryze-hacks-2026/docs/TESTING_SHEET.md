# Testing sheet

For the teammate who tests. About 30 to 45 minutes. Write what you saw, not what you expected. Mark each line ✓, ✗ or "skipped", and add a note for every ✗.

## Setup

1. Install Node.js 20 or newer.
2. In `offscript-ryze-hacks-2026`, run `npm start` and open http://127.0.0.1:3000.
3. Note your browser, version, operating system and screen size at the top of your notes.

## A. One full run (dns family, demo mode on)

| # | Do this | You should see | Result |
|---|---|---|---|
| A1 | Pick "Name resolution", press "Demo mode: fixed scenarios" | Baseline, "Coach off · on your own", a 3D network view (or the flat diagram if your browser has no WebGL) and a device list | |
| A1b | Press the rotate buttons, then Reset view, then Flat diagram, then 3D view | The view turns and resets; the flat diagram and the 3D view swap; the device list never changes | |
| A2 | Before running checks | A short "How to work in the lab" list | |
| A3 | Pick a device, run two or three checks | The check's path lights up in the view; each result appears under Observations with a Cite box | |
| A4 | Press Submit answer with nothing filled in | A confirm step; parts you skipped show "not attempted", not a hidden zero | |
| A5 | Go to practice | The coach panel appears | |
| A6 | Press Ask for a hint three times | Hints get more specific; each says "Built-in hint" (or "AI coach" if a key is set); the count goes down | |
| A7 | Choose a fix and press Preview settings | A before and after of the setting, no score | |
| A8 | Submit a correct answer | Score with a reason for every point | |
| A9 | Switch the coach off and go to transfer | A short animation, "Your turn — new scenario, same underlying skill", a "what changed" list (coach, devices, network, app, same skill) and no coach panel | |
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
| B5 | Start two sessions with "Try the lab" (not demo mode): are the networks different? | |
| B6 | Two demo sessions: are they the same? | |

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
| D6 | Display → Network view → Flat: the lab shows the 2D diagram, and it stays after a reload | |
| D7 | Display → Pointer accent → On: a small dot follows the mouse, the normal pointer stays; with reduced motion on, no dot | |
| D8 | With reduced motion on, run a check and do the Independence Switch: no camera movement or tracing animation, same information | |

## E. Phone

| # | Check | Result |
|---|---|---|
| E1 | Open on a phone (same Wi-Fi: run with `HOST=0.0.0.0 npm start` and use the laptop's address) | |
| E2 | Full run possible; buttons easy to tap; no sideways scrolling | |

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
