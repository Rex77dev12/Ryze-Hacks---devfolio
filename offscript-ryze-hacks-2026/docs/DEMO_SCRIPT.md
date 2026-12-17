# Demo video and live demo

## The video

**Watch it:** https://youtu.be/boobNKFAOAo

Recorded on 17 December 2026 from the real app (main branch, commit 022493f): 2:47 long, 1920 × 1080, silent, with captions burned in. The limit is 3:00.

What a viewer should know:

- A script played the session and chose the answers on purpose. The scores (35, 100, 90) are what the app gave that scripted run. They are not a student's result.
- The coach is the built-in hints. No AI model was connected.
- The study on the landing page is about a different tool.
- There is no narration and no voice of any kind; the captions carry the story.
- Parts are sped up, and each sped-up part shows a corner label such as "2x speed" (1.25× to 3×). Each result screen is held still for 1.5 to 2.5 seconds so the score can be read.
- It was captured in a headless Chrome browser in a cloud workspace at 1280 × 720 and scaled up to 1080p, so text is slightly soft. The 3D stage was drawn without a graphics card there, so its animation is choppy (about 4 to 8 updates a second).
- The capture, captions and edit were scripted with Claude Code.

| Time | On screen (speed) | Caption |
|---|---|---|
| 0:00 | Landing page (real speed) | "Silent demo with captions. A script plays the app, so the scores below are not a student's." |
| 0:05 | Landing page, coach lamp | "AI can help students get through practice. But can they still solve the problem once the AI is gone?" / "The amber lamp is the coach. On, the whole network is lit for you. Off, only what you check lights up." |
| 0:19 | The study chart | "A 2025 study of nearly 1,000 high-school students: GPT-4 raised maths practice grades by 48%." / "When it was taken away, they did 17% worse than students who never had it." |
| 0:27 | The three networks section | "OFFSCRIPT is for people starting out in networking, IT support and cybersecurity." / "You fix a broken network three times: alone, with a coach, then alone on a network you have never seen." |
| 0:34 | Round 1 alone (2×): a ping that works, then one that stops at 192.0.2.254 | "Round 1, alone. Pick a device and run a check…" / "Red marks where a check stopped. Every result comes from a network simulator, not from an AI." |
| 0:46 | Two cited checks, wrong cause and wrong fix: 35 | "This first try cites some evidence, but names the wrong cause and the wrong fix." / "Score alone: 35 out of 100." |
| 0:59 | Round 2 with the coach (3×): three built-in hints, the lamp swings to printer-2f, three checks, full answer: 100 | "Round 2: the coach joins as an amber lamp…" / "Here it is our built-in hints, not an AI model. Either way it never sees the answer key and never grades." / "With the coach: 100 out of 100." |
| 1:29 | The switch (real speed): coach off, a new network rises | "The lamp goes out. A new network, the same kind of fault. This is the score that counts." |
| 1:37 | Round 3 alone on a new network (2.5×): two checks, cause, fix and prediction: 90 | "The server tries the fix on a copy of the network. Plain code grades it, with a reason for every point." / "Score alone on a new network: 90. Right cause and fix, but only 2 of the 3 pieces of evidence." |
| 1:56 | Evidence map (1.25×): 35, 100, 90, "Revisit first", skills before and after | "The evidence map keeps the scores apart…" / "It names the skill to revisit first: diagnosing gateways and routes." |
| 2:16 | Keyboard and display settings (1.75×) | "It works from the keyboard: Tab to a device, Enter to run a check." / "Larger text, high contrast, or a flat diagram instead of the 3D stage. No sign-up and no timer." |
| 2:28 | Terminal output from 17 December: `npm test` 61/61, `npm run eval:tutor` 540 hints checked with 0 failed, 1,920 bad outputs with 0 accepted | "61 automated tests pass. We tried 1,920 bad hints on the coach's safety filter, and none got through." |
| 2:38 | End card: name, tagline, repository link, "Built with Claude Code", and "Silent recording with captions · scripted run · built-in coach, no AI model" | "We have not tested it with students yet, so we do not claim it improves learning. That is the next step." |

An earlier voice-over version (2:43, synthetic Kokoro-82M narration, real speed) was described in this file on 13 December. It is not the uploaded video, and its file is not in this repository.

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

## Uploaded

- Repository made public and video uploaded to YouTube by the team on 17 December 2026.
- Before submitting, play https://youtu.be/boobNKFAOAo in a private window while signed out.

## If you record a new one

- Use a clean browser profile; no bookmarks, tabs or names on screen.
- If you cut or speed anything up, put a caption saying so. Numbers on screen must come from that recording.
- If you show the AI coach, a key must be set on the server; check the label says "AI coach".
- Keep it under 3:00.
