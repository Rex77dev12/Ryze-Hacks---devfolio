# Notes for coding agents

OFFSCRIPT: Node.js 20+, ESM, zero runtime dependencies. Read README.md, then docs/ARCHITECTURE.md.

## Commands

- `npm test` — all tests (must pass before any commit)
- `npm run eval:tutor` — offline coach safety evaluation (must report 0 wrongly accepted)
- `npm install --no-save jsdom && npm run ui:smoke` — UI smoke test
- `npm install --no-save @sparticuz/chromium@131 puppeteer-core@23 && npm run browser:check` — full run in headless Chrome, screenshots to /tmp/offscript-shots
- `npm start` — server on http://127.0.0.1:3000

## Frontend rules (see docs/DESIGN.md)

- No build step. Plain ES modules in `public/` and `public/js/`.
- The content security policy blocks inline styles and scripts: change styles with classes or `element.style`, never a `style` attribute.
- The device list is the accessible path through the lab. The 3D view is decoration over the same data and must always have the flat diagram as a fallback.
- Every number on screen comes from the server. The landing study figure stays labelled as an external study.
- Teal means on your own, amber means coach on. Keep colour plus a text label.
- `.coach`, `.switch` and `.result` are component classes; do not reuse them as modifiers.

## Hard rules

- The answer key, model internals and change keys never go in a public scenario, an API response or a coach request. `tests/core.test.js` checks this; keep it passing.
- The AI never grades. Grading stays deterministic in `src/core/scoring.js`.
- Hints only in practice. Keep the server-side phase guards.
- Never commit secrets, `.env` files or real student data. Settings are listed by name only in `.env.example`.
- Never invent results, users, accessibility checks or deployment status in docs. Update docs/EVIDENCE.md only with output you actually ran.
- Keep the AI usage disclosure in README.md accurate.

## Git policy (from the team, applies to every agent and subagent)

- Never add yourself, Claude, Anthropic or any AI agent as a commit author, co-author or contributor.
- Never add "Co-authored-by" or any other AI attribution trailer to commit messages. Check the message before every commit.
- Use the repository's existing human author identity. Do not change git username, email or authentication settings.
- Do not add AI agents as GitHub collaborators or team members.
- Do not rewrite existing history or remove historical attribution.
