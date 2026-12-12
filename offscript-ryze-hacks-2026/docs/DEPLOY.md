# Deploying

OFFSCRIPT is one Node.js process with no build step. Any host that runs Node 20+ works. It has not been deployed yet; these are the steps the team needs.

1. Use the folder `offscript-ryze-hacks-2026` as the app root. Start command: `npm start`. No install step is needed unless you enable the AI coach (`npm install @anthropic-ai/sdk`).
2. Set environment variables in the host's settings (never in the repository):
   - `HOST=0.0.0.0` and the `PORT` your host gives you
   - `OFFSCRIPT_SECRET` = a long random string
   - `OFFSCRIPT_HTTPS=1` when the public URL is HTTPS
   - `OFFSCRIPT_TRUST_PROXY=1` only if the host puts a reverse proxy in front and sets `X-Forwarded-For`
   - optional AI coach: `ANTHROPIC_API_KEY`, `OFFSCRIPT_TUTOR_MODEL`, and a modest `OFFSCRIPT_TUTOR_DAILY_CAP`
3. Run a **single instance** (sessions are in memory). Health check path: `/health`.
4. After deploying, open the URL in a private window, run one full session, and fill in the "Deployed" rows of [EVIDENCE.md](EVIDENCE.md).

Free hosting plans may sleep when idle; the first request then takes longer and any in-memory sessions are gone. Note this for judges if it applies.
