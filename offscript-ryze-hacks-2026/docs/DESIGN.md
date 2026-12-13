# Design

How OFFSCRIPT looks and moves, why, and how to extend it without breaking it. Everything below describes code in `public/`. Measurements are in [EVIDENCE.md](EVIDENCE.md).

## The idea: a rehearsal stage, where light is evidence

An actor rehearses with a prompter, then performs without one. OFFSCRIPT asks the same of a student, so the network stands on a dark stage and light shows what is known.

**One rule: colour comes only from light.** Surfaces are neutral. Three lights carry meaning, and nothing else is coloured.

| Light | Means | Where it appears |
|---|---|---|
| Daylight blue | You proved this yourself | A device that answered, the path a check took, unaided scores, skills shown alone |
| Tungsten amber | The coach | The practice lamp, hints, the practice score |
| Red | A check stopped here | The point of failure, failed observations, skills that need practice |

Every coloured state also says what it is in words, so colour is never the only signal.

### Directions considered

| Direction | Why it was not chosen |
|---|---|
| Drafting table: the network as a technical drawing on light paper | Calm and readable, but nothing about it explains coach on versus coach off |
| Operations centre: dark dashboard, glowing panels | The expected look for a networking tool, and it suggests live monitoring the app does not do |
| **Rehearsal stage** | Chosen. "Off script" is already a stage term, and switching the coach off can be one physical event: the lamp goes out |

## The moment to remember

| Step | What the student sees | What drives it |
|---|---|---|
| Normal | The coach's amber lamp lights the practice network | `phase` is `practice` |
| Event | The student presses "Switch the coach off" | `POST /api/advance` succeeded |
| Change | The lamp dies, the old network sinks, a new one rises in the dark | `stage.change(next, { lampOff: true })` |
| Consequence | Only the student's own laptop is lit, and the coach panel is gone | The server refuses hints in transfer |
| Evidence | Each check lights exactly the devices and links it reached | `hops` in the server's reply |
| Next step | After submitting, light runs to the app only if the fix works | The server's graded result |

The lamp also works during practice: when a hint suggests a check, it swings to that device.

### What the light may claim

The picture must never say more than the student has shown. This is enforced in `public/model.js` and tested in `tests/view-model.test.js`.

- A device lights only if a check actually reached it or read its configuration.
- The coach's lamp shows where things are, never whether they work. The caption says so.
- After a working fix, only devices and links that "the app opens by name" must have used are lit. A printer stays dark.
- A fix that does not work lights nothing new.
- The landing page replays two checks recorded from the real simulator (`scripts/record-preview.mjs`). It is not a drawing.

## Tokens

Defined once at the top of `public/styles.css`.

| Group | Tokens | Use |
|---|---|---|
| Stage | `--stage` `#101214`, `--stage-2`, `--stage-3`, `--stage-line`, `--chalk`, `--chalk-2` | Dark half: the network and its controls |
| Paper | `--paper` `#e9ebec`, `--sheet`, `--ink`, `--ink-2`, `--rule` | Light half: the answer, results and reading |
| Light on stage | `--day` `#8cc4f5`, `--lamp` `#f2a65a`, `--stop` `#ff7a66` | The three lights on dark |
| Light on paper | `--day-ink`, `--lamp-ink`, `--stop-ink`, plus `-wash` and `-mark` versions | The same three lights on a light page |
| Time | `--quick` 140 ms, `--slow` 900 ms | Controls answer quickly; the stage moves slowly |

Set `data-surface="paper"` on a container to switch text, buttons and focus colour to the light set.

**Type.** Archivo sets the interface. Courier Prime, a screenplay face, is used for what the stage reports: observations, addresses and captions (and half of the wordmark). Buttons, headings and explanations are always Archivo.

**Shape.** Corners are 3 px, apart from the lamp switch and the ends of chart bars. There are no decorative gradients, glass panels, icon sets or floating cards. Rules and spacing separate things; a box means something can be operated.

**Wording.** Short, plain and specific. Buttons say what happens ("Switch the coach off"). The next-step line and the tour may mention the controls but never hint about the network; tests check this.

## First screen and tour

The first screen says one thing and offers one main button, **Try the lab**. Everything else is quieter: the tour is a text link, and the kind of fault is a small choice below it that already has an answer.

**Take the two-minute tour** starts a demo session, the same for everyone. One bar shows "Tour 1 of 5", one line about what to do now, and a way to skip. The bar sits under the header on wide screens and at the bottom, near the thumb, below 1100 px. It points at controls and never at the fault. If parts were skipped, the last line says there is nothing to compare yet and offers "Try it for real".

## Layout

| Width | Layout |
|---|---|
| 1100 px and up | The stage stays put on the left; the answer sheet scrolls on the right with four tabs |
| Below 1100 px | Stacked. Devices become a list of buttons under the stage |
| 560 px and below | Phone spacing. The headline and buttons come first, then the stage. Each device in the list shows its role |
| 1100 px and up, 760 px tall or less | Tighter spacing for short laptop screens |

Device labels are real buttons placed over the 3D picture. When they would collide, addresses fold away first, then the "no answer" mark and network names step aside or hide. The same facts stay in the caption and the device bar.

## 3D stage

`public/stage.js` decides what is on the stage and how it moves. `public/gl.js` draws it. Neither knows about the API: `app.js` passes in public scenario data.

It is a small WebGL2 renderer written for this project. A library was considered and rejected: the app has no build step or runtime dependencies, its security policy allows only its own scripts, and the stage needs a short fixed list of shapes.

| Part | How |
|---|---|
| Materials | Physically based shading: roughness and metalness per part |
| Light | A key lamp with soft shadows, small local lights, and soft boxes for reflections |
| Floor | Painted boards with a blurred reflection of the set |
| Finish | Multisampling, restrained bloom, filmic tone mapping, dithering |
| Shapes | Built in code from bevelled boxes and discs. There are no model files or textures to download |

**It only draws when something changes.** A still stage makes no draw calls.

**It steps down when slow.** If the typical frame takes longer than 24 ms it lowers resolution, then drops reflections and some smoothing, then lowers resolution again.

**It is never required.** A flat SVG diagram with the same buttons and the same words takes over when WebGL2 is missing, the browser reports software graphics, a shader fails, the graphics context is lost, or the student picks Display → Flat diagram.

### Functions

| Call | Purpose |
|---|---|
| `show(scenario, { lit, coachOn, portrait })` | Put a network on the stage |
| `play(receipt, lit)` | Animate one check along its real path |
| `change(next, { lampOff, coachOn, onSwap })` | Swap networks |
| `outcome(lit)` | Show whether the fix worked |
| `setCoach(on)`, `point(nodeId)` | The coach's lamp |
| `select(id)`, `hover(id)`, `pick(x, y)` | Choosing devices |
| `showSkills(graph, status, { portrait, still })` | The evidence map |

## Lens cursor

`public/cursor.js`: a small glass bead, drawn as a real 3D shape and lit by the same lights as the stage. It opens into a ring over anything that can be pressed.

It only decorates:

- A dot always marks the exact click point, and the lens never receives a click.
- The normal cursor stays over observations, text boxes, menus and disabled controls.
- It turns itself off for touch, reduced motion, high contrast or missing WebGL2, and from Display → Pointer → System.
- It stops drawing when the pointer rests.

Settings are in the `CURSOR` object at the top of the file: size, bead and ring radius, spring and damping, trail, click pulse, magnet distance and idle time.

| Attribute | Effect |
|---|---|
| `data-cursor="device"` | Wider ring, used for devices |
| `data-cursor="system"` | Keep the normal cursor here |
| `data-cursor="lens"` | Use the lens where the normal cursor would otherwise stay |
| `data-light="coach"` | Tint the lens amber; everywhere else it is blue, or amber during practice |
| `data-magnet` | Let a primary button lean up to 5 px towards the pointer |

## Motion

| Kind | Time | Example |
|---|---|---|
| Control feedback | 140 ms | Hover, press, tab change |
| A check | Depends on distance | Light travels hop by hop, then stops or arrives |
| A change of act | About 3.5 s | The Independence Switch |

Motion always shows cause and effect; nothing loops for decoration. With reduced motion on, in Display or in the operating system, every stage change is immediate and the result is the same.

## Extending it

- **New device type:** add its shape to `BUILD`, plus `HEIGHT` and `FOOT`, in `stage.js`. The flat diagram needs no change unless you want a new symbol.
- **New fault family or scenario:** the stage reads public scenario data, so it should need no change. Run `node scripts/record-preview.mjs` to refresh the landing page; a test fails if you forget.
- **New view:** build it in `app.js`, return `{ el, update }`, and call `set.use(...)` if it needs the stage. Mark text that covers the stage with `data-over="left"`, `"top"` or `"bottom"` so the set moves clear of it.
- **New colour:** do not add one. If something needs colour, decide which of the three lights it is.

Before merging a visual change, check it at 1280×720 and 390×844, with the flat diagram, with high contrast and with the keyboard only. Then run `npm test` and `npm run ui:smoke`.

## Known gaps

- Text contrast, layout and speed were checked by scripts in desktop Chrome on one laptop. Safari, Firefox, real phones, slower graphics chips and screen readers have not been tried.
- The first moments of the landing page can drop a frame while the graphics start.
- Very short windows hide some marks on the stage to keep labels readable.
