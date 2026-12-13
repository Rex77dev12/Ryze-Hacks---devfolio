# Demo video script (target 2:50, hard limit 3:00)

Record the real app at normal speed. If you cut or speed anything up, put a caption saying so. Start it with **Take the two-minute tour**: its scenarios are the same every time, so the run can be repeated. Every number on screen must come from the actual recording, not from this script.

| Time | On screen | Say (roughly) |
|---|---|---|
| 0:00–0:15 | Title card, then the study citation, labelled "external study" | "AI can help students finish practice. A 2025 PNAS study found unrestricted GPT-4 raised practice grades by 48%, but students did 17% worse once it was taken away. Can a student solve a new problem after the AI leaves?" |
| 0:15–0:35 | Landing: switch the Coach light off and let two checks light the stage. Take the two-minute tour → baseline, run one check that works and one that fails | "OFFSCRIPT is a fictional campus network. Light is evidence: a device lights up only when a check really reaches it. Every result is computed by a simulator, not written by an AI. First the student tries alone." |
| 0:35–0:58 | Practice, under the amber lamp: ask for hints until the lamp swings to a device, point at the source label, preview a fix, submit | "In practice a coach gives graded hints. It never sees the answer key, and its output is checked before you see it. The label says where each hint came from. The coach never grades." If no key is set, say plainly that this is the built-in coach. |
| 0:58–1:28 | Press "Switch the coach off" and stay silent while the lamp dies and the new network rises. Then transfer: checks, cite evidence, diagnosis, fix, prediction, submit. Let the light run to the app | "Now the coach switches off. New network, same kind of fault. The student has to find the evidence, name the cause, fix it and predict the result." |
| 1:28–1:52 | Evidence map: B, P, T, signed changes, skill graph and table, Revisit first | "The evidence map separates what the student did alone from what the coach helped with, and names the first skill to revisit. It shows a difference, not a cause." |
| 1:52–2:12 | Keyboard run for a few seconds, then Display: flat diagram, high contrast. A second seed | "Everything works from the keyboard, with larger text, high contrast and reduced motion. Each family has three variants with fresh names and addresses." |
| 2:12–2:38 | Terminal: `npm test` and `npm run eval:tutor` output | "61 automated tests, and a coach safety check that tried 1,920 bad outputs and accepted none. We have not tested it with students yet." Replace with real pilot numbers only if a pilot actually ran. |
| 2:38–2:53 | End card: name, tagline, demo URL, repo URL, team names, "built with Claude Code" | "OFFSCRIPT: learn with a coach, prove it without one." |

## Live demo in about two minutes

Use this in front of judges. Tour scenarios are the same every time, so these steps always work. The line at the top (at the bottom on a phone) also tells you what to do next.

1. **Landing.** Switch the Coach light off. Two checks light only what they reach. Say: "Light is evidence."
2. Choose "Default gateway and routing", then press **Take the two-minute tour**. Click **files-01** → "Ping from the student laptop" (it answers), then **portal-srv** → "Ping from the student laptop" (it stops at an address nobody owns).
3. **Skip to practice.** Ask for a hint three times. The third one names a check, and the lamp swings to that device.
4. **Skip to the switch.** Say nothing for three seconds.
5. **Start transfer.** Run three checks: **dns-local** → Ping, **grades-hub** → Ping, **guest-router** → Read configuration. Tick Cite on all three.
6. Diagnosis: "The client's gateway has no route to the remote network". Fix: "On guest-router, add a route…". Prediction: "Remote services become reachable and local services keep working". Submit. The light runs through to the app.
7. **See my evidence map.** Baseline and practice show a dash and say "handed in blank", because you skipped them. Say so: "I skipped those two, so it refuses to compare them."

To show real differences between attempts, play baseline and practice in full. Never describe a demo score as a student's result.

If the 3D stage does not appear, carry on. The flat diagram has the same buttons and the same steps.

## Before recording

- Use a clean browser profile; no bookmarks, tabs or names on screen.
- Zoom so text is readable on a phone screen.
- Run through once off camera.
- If you show the AI coach, a key must be set on the server; check the label says "AI coach".

## After recording

- Check the length is under 3:00.
- Upload as public or unlisted, and play it in a private window while signed out.
