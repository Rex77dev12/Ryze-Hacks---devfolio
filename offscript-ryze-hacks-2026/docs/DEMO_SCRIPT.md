# Demo video and live demo

## The video

Recorded on 13 December 2026 from the real app: 2:43 long, 1920 × 1080, with captions on screen. The limit is 3:00. It is not uploaded yet, so there is no link here.

What a viewer should know:

- A script played the session and chose the answers on purpose. The scores are not a student's result.
- The coach is the built-in one. No AI model was connected.
- The study is about a different tool.
- Nothing is sped up. The narration is a synthetic voice (Kokoro-82M).

| Time | On screen | Narration |
|---|---|---|
| 0:00 | Landing page. The Coach light is switched off; two checks light only what they reach | "AI can help students get through their practice. But can they still solve the problem once the AI is gone?" |
| 0:09 | The study chart on the landing page | "In a 2025 study of nearly a thousand high-school students, GPT-4 raised practice grades in maths by 48%." |
| 0:18 | The same chart | "When it was taken away, they did 17% worse than students who never had it." |
| 0:23 | The three networks section | "OFFSCRIPT is for people starting out in networking, IT support and cybersecurity." |
| 0:28 | The same section | "You fix a broken network three times: alone, with a coach, then alone again on a network you have never seen." |
| 0:37 | Baseline: a ping that works | "First, alone. You choose a device and run a check. Light is evidence: a device lights up only when a check really reaches it." |
| 0:45 | A ping that stops at an address nobody owns | "Red marks where a check stopped. Every result comes from a network simulator, not from an AI." |
| 0:50 | Two pieces of evidence, wrong cause, wrong fix: 35 | "This first try finds some evidence, but names the wrong cause." |
| 0:57 | Two hints, then the third swings the lamp to a device | "Now the coach joins, as an amber lamp. It asks questions, and points at what to check next." |
| 1:04 | The suggested check, two more, then the answer: 100 | "It can be an AI model or, as in this video, our built-in hints. Either way, it never sees the answer key, and it never gives a grade." |
| 1:16 | The result | "With the coach, full marks. So now we take it away." |
| 1:23 | Three seconds of silence while the lamp goes out and a new network rises | "A new network, with the same kind of fault. This is the score that counts." |
| 1:27 | Two checks and the answer | "You find the evidence, name the cause, choose a fix, and predict what it will do." |
| 1:34 | The fix works and the light runs to the app: 90, with the reasons | "Then the server tries your fix on a copy of the network. Plain code does the grading, with a reason for every point." |
| 1:43 | The three scores | "The evidence map keeps them apart: amber for the score with help, blue for what you did alone." |
| 1:48 | The skill steps, then "Revisit first" | "With the coach, 100. Alone, 90: the right answer, but no evidence for the cause. So it names the skill to revisit first." |
| 1:57 | Practice and transfer rows side by side | "Network simulators exist, and so do AI tutors. We did not find one that shows the same skill with help and without it, side by side." |
| 2:06 | A check run from the keyboard, then large text, high contrast and the flat diagram | "It works from the keyboard, with larger text, high contrast, or a flat diagram. No sign-up, no names, no timer." |
| 2:14 | The simulator's source | "We built it with Claude Code, in plain JavaScript, with our own simulator and 3D stage." |
| 2:20 | Saved output of `npm test` and `npm run eval:tutor` | "61 automated tests pass. We also tried 1,920 bad hints on the coach's safety filter, and none got through." |
| 2:29 | Landing page, coach off | "We have not tested it with students yet, so we do not claim that it improves learning. That is the next step." |
| 2:36 | End card: repository link, Claude Code and synthetic voice credited | "OFFSCRIPT. Learn with a coach. Prove it without one." |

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

## Before uploading

- Make the repository public first. The video shows its address.
- Upload as public or unlisted on YouTube or Vimeo, with the captions file.
- Play it in a private window while signed out.
- Put the link in [SUBMISSION.md](SUBMISSION.md) and the README.

## If you record a new one

- Use a clean browser profile; no bookmarks, tabs or names on screen.
- If you cut or speed anything up, put a caption saying so. Numbers on screen must come from that recording.
- If you show the AI coach, a key must be set on the server; check the label says "AI coach".
- Keep it under 3:00.
