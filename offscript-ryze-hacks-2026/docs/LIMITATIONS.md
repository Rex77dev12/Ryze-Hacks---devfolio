# Known limitations

Stated plainly so judges and users can weigh the results.

## What the scores mean
- B, P and T come from one learner in one session. There is no control group, so T − B and P − T describe that session only. They do not show that the coach, or OFFSCRIPT, caused any change.
- Baseline, practice and transfer variants are designed to test the same skill at a similar level. That equivalence has not been measured.
- "Shown on your own" means in this app's transfer scenario. OFFSCRIPT cannot see or stop another AI tool, a search engine or a friend. It is not an exam, a proctor, an AI detector or a credential.
- Nothing is timed and time is not scored.

## The simulator
- Fictional, simplified networks (see [SCENARIOS.md](SCENARIOS.md)). Real networks have firewalls, caches, timing and many more failure modes.
- Three fault families with three variants each. Seeds vary names, addresses and labels, not the shape of the fault.

## The coach
- The built-in coach is template text per skill and tier. It does not read the student's question; the AI coach does.
- The AI coach has not been run against a live model in this build (no API key was available while building). Its adapter is tested with a mocked client. Run `npm run eval:tutor -- --live` with a key to measure real output.
- The output check uses patterns and the known answer labels. A paraphrased giveaway could pass it. The coach also never sees the answer, which limits what it could give away.

## Engineering
- Sessions live in server memory: a restart ends them, and only one server instance can be used. A shared store would be needed to scale out.
- Rate limits and the daily AI cap are per process.
- No accounts, no teacher dashboard, no delayed (24-hour) re-check, no 3D view, no custom cursor.

## Not yet done (see STATUS.md)
- No check in a real browser by a person, no screen-reader test, no accessibility audit, no mobile device test.
- No deployment, no performance measurement.
- No student pilot. No user feedback exists yet.
