# Deploying

OFFSCRIPT is one Node.js process with no build step. Any host that runs Node 20+ works. It has not been deployed yet; these are the steps the team needs.

1. Use the folder `offscript-ryze-hacks-2026` as the app root. Start command: `npm start`. No install step is needed unless you enable the AI coach (`npm install @anthropic-ai/sdk`).
2. Set environment variables in the host's settings (never in the repository):
   - `HOST=0.0.0.0` and the `PORT` your host gives you
   - `OFFSCRIPT_SECRET` = a long random string
   - `OFFSCRIPT_HTTPS=1` when the public URL is HTTPS
   - `OFFSCRIPT_TRUST_PROXY=1` only if the host puts a reverse proxy in front and sets `X-Forwarded-For`
   - `OFFSCRIPT_RATE_PER_MIN`: API requests a minute per address, 240 by default. Every check, hint and submit is one request. Page files have their own allowance, ten times larger. For a class or a judging room behind one shared address, use 2000 or more
   - `OFFSCRIPT_SESSIONS_PER_HOUR`: the default is 30 new sessions an hour per address. Raise it for the same reason
   - optional AI coach: `ANTHROPIC_API_KEY`, `OFFSCRIPT_TUTOR_MODEL` (for example `claude-opus-5-5`), and a modest `OFFSCRIPT_TUTOR_DAILY_CAP`. Leave `OFFSCRIPT_TUTOR_EFFORT` at `low` so hints arrive quickly, or set it to `none` if you pick an older model that does not accept it
3. Run a **single instance** (sessions are in memory). Health check path: `/health`. There is nothing to build for the 3D stage: its files are served from `public/` like the rest.
4. After deploying, open the URL in a private window, run one full session, and fill in the "Deployed" rows of [EVIDENCE.md](EVIDENCE.md).

Free hosting plans may sleep when idle; the first request then takes longer and any in-memory sessions are gone. Note this for judges if it applies.
