# Demo video script (target 2:50, hard limit 3:00)

Record the real app at normal speed. If you cut or speed anything up, put a caption saying so. Use demo mode (the "Demo mode: fixed scenarios" button) so the run can be repeated. Every number on screen must come from the actual recording, not from this script.

| Time | On screen | Say (roughly) |
|---|---|---|
| 0:00–0:15 | Title card, then the study citation, labelled "external study" | "AI can help students finish practice. A 2025 PNAS study found unrestricted GPT-4 raised practice grades by 48%, but students did 17% worse once it was taken away. Can a student solve a new problem after the AI leaves?" |
| 0:15–0:35 | Landing → "Demo mode: fixed scenarios" → baseline, run two checks and let the path trace in the 3D view | "OFFSCRIPT is a fictional campus network. Every result here is computed by a simulator, not written by an AI. First the student tries alone." |
| 0:35–0:58 | Practice: ask for a hint, point at the source label, preview a fix, submit | "In practice a coach gives graded hints. It never sees the answer key, and its output is checked before you see it. The label says where each hint came from. The coach never grades." If no key is set, say plainly that this is the built-in coach. |
| 0:58–1:28 | The Independence Switch animation and its "what changed" list, then transfer: probes, cite evidence, diagnosis, fix, prediction, submit | "Now the coach switches off. New network, same kind of fault. The student has to find the evidence, name the cause, fix it and predict the result." |
| 1:28–1:52 | Evidence map: B, P, T, signed changes, skill graph and table, Revisit first | "The evidence map separates what the student did alone from what the coach helped with, and names the first skill to revisit. It shows a difference, not a cause." |
| 1:52–2:12 | Keyboard run for a few seconds, display settings, device list and the Flat diagram button instead of the 3D view, a second seed | "Everything works from the keyboard, with larger text, high contrast and reduced motion. Each family has three variants with fresh names and addresses." |
| 2:12–2:38 | Terminal: `npm test` and `npm run eval:tutor` output | "46 automated tests, and a coach safety check that tried 1,920 bad outputs and accepted none. We have not tested it with students yet." Replace with real pilot numbers only if a pilot actually ran. |
| 2:38–2:53 | End card: name, tagline, demo URL, repo URL, team names, "built with Claude Code" | "OFFSCRIPT: learn with a coach, prove it without one." |

## Before recording

- Use a clean browser profile; no bookmarks, tabs or names on screen.
- Zoom so text is readable on a phone screen.
- Run through once off camera.
- If you show the AI coach, a key must be set on the server; check the label says "AI coach".

## After recording

- Check the length is under 3:00.
- Upload as public or unlisted, and play it in a private window while signed out.
