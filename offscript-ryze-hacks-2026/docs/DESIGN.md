# Design notes: "Signal Bench"

The frontend was redesigned on 13 December 2026. Project rules came first: the working lab, honest data and accessibility take priority over visual effects. Nothing in the redesign changed the server, the API or grading.

## Three directions we compared

| Direction | Idea | Why not, or why |
|---|---|---|
| Field notebook | Paper, ink and handwriting (the first version) | Friendly, but it hid the one thing the product is about: the difference between work with a coach and work without one |
| Ops console | Dark, neon, glowing dashboards | Looks like every "cyber" demo and makes small text hard to read |
| **Signal Bench** (chosen) | A calm graphite workbench where colour always means one thing | The coach and the student's own work are always visibly different, so the Independence Switch is something you can see |

## Colour has one meaning each

| Token | Colour | Means |
|---|---|---|
| teal | `#5fd1b5` | On your own (baseline, transfer, the "check worked" mark) |
| amber | `#f0a64a` | Coach on (practice, hints, the coach ring in the 3D view) |
| coral | `#ff6b5a` | A check failed |
| focus | `#ffd98a` | Keyboard focus outline |

Colour is never the only signal: every state also has a text label. High-contrast and larger-text settings change the tokens, not the layout.

## The 3D network view

- It is drawn with plain WebGL from the same scenario data the server sends. It shows no device, link or result that is not in that data.
- Running a check traces its real path through the network. Checks that worked and failed get the same marks as in the observation list.
- The device list is the accessible way to work in the lab. The 3D view is decoration over it, marked `role="img"` with a text label.
- A "Flat diagram" button switches to the 2D diagram at any time. Display settings → Network view saves the choice.
- If WebGL is missing or the browser drops the 3D view, the lab falls back to the flat diagram on its own.
- Rotate and Reset view are buttons, so no drag gesture is needed.

## Motion

- The Independence Switch plays a short animation as the coach ring fades and the new network rises.
- Reduced motion (the app setting, or the system setting) turns off camera movement, path tracing and the switch animation. The same information stays on screen.

## Pointer accent

A small optional dot that follows the mouse. It is **off by default**, because the lab is for learning and the accent adds nothing to it. When on, it never replaces the system pointer, ignores touch, is hidden from screen readers and is not drawn with reduced motion.

## Rules that keep the design honest

- The content security policy blocks inline styles and scripts. Styles change through classes or the CSSOM only.
- The study figure on the landing page is labelled as an external study, not an OFFSCRIPT result.
- Every number on screen comes from the server.
- `.coach`, `.switch` and `.result` are component class names (tests rely on `.coach`). Modifier classes use other names, such as `c-coach` and `st-switch`.

## Screenshots

Taken with headless Chrome by `npm run browser:check`, in [screenshots/](screenshots/): landing, practice lab with the 3D view, Independence Switch, evidence map, and the lab on a 390 px wide phone screen.
