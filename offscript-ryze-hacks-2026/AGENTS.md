# Notes for coding agents

OFFSCRIPT: Node.js 20+, ESM, zero runtime dependencies. Read README.md, then docs/ARCHITECTURE.md.

## Commands

- `npm test` — all tests (must pass before any commit)
- `npm run eval:tutor` — offline coach safety evaluation (must report 0 wrongly accepted)
- `npm install --no-save @anthropic-ai/sdk && npm run coach:connection` — AI coach path through the official SDK against a local stand-in (no key, no cost)
- `npm install --no-save jsdom && npm run ui:smoke` — UI smoke test
- `npm install --no-save playwright-core && npm run ui:browser` — layout, keyboard, contrast and speed in real Chrome (about eight minutes; add `-- layouts`, `robust`, `contrast` or `speed` for one part)
- `node scripts/record-preview.mjs` — refresh the landing page after changing scenarios or the simulator
- `npm start` — server on http://127.0.0.1:3000

## Hard rules

- The answer key, model internals and change keys never go in a public scenario, an API response or a coach request. `tests/core.test.js` checks this; keep it passing.
- The AI never grades. Grading stays deterministic in `src/core/scoring.js`.
- Hints only in practice. Keep the server-side phase guards.
- Never commit secrets, `.env` files or real student data. Settings are listed by name only in `.env.example`.
- Never invent results, users, accessibility checks or deployment status in docs. Update docs/EVIDENCE.md only with output you actually ran.
- Keep the AI usage disclosure in README.md accurate.
- Read docs/DESIGN.md before changing `public/`. Light on the stage is evidence: never light a device or link that no check has shown to work. Colour has three meanings only.
- Everything on the 3D stage must also work in the flat diagram and from the keyboard. Keep the security policy: no inline script or style, no outside files.

## Git policy (from the team, applies to every agent and subagent)

- Never add yourself, Claude, Anthropic or any AI agent as a commit author, co-author or contributor.
- Never add "Co-authored-by" or any other AI attribution trailer to commit messages. Check the message before every commit.
- Use the repository's existing human author identity. Do not change git username, email or authentication settings.
- Do not add AI agents as GitHub collaborators or team members.
- Do not rewrite existing history or remove historical attribution.
