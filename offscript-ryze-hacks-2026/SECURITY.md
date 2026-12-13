# Security

## Design
- **No secrets in the repository.** The only secret-like settings (`OFFSCRIPT_SECRET`, `ANTHROPIC_API_KEY`) are read from the environment. `.env` files are git-ignored; `.env.example` lists names only.
- **Answer key stays on the server.** The browser receives a public view only; a test checks it contains no key, model or change internals.
- **Sessions:** 144-bit random id in an `HttpOnly`, `SameSite=Strict` cookie (`Secure` when `OFFSCRIPT_HTTPS=1`). Seven-day expiry, size-capped store, delete on request.
- **CSRF:** every state-changing request needs the `X-Requested-With: offscript` header and, when an `Origin` header is present, a same-origin match. No CORS is enabled.
- **Input:** JSON only, 16 KB limit, strict schemas that reject unknown fields, bounded strings and arrays, and allow-listed ids.
- **Abuse limits:** per-IP request and session-creation limits (page files have a separate, larger one), per-attempt check limit, hint caps per attempt and session, a daily cap on AI calls, request and header timeouts.
- **Headers:** a strict Content-Security-Policy (`default-src 'self'`, no inline script or style), `X-Content-Type-Options`, `Referrer-Policy: no-referrer`, `X-Frame-Options: DENY`, `Permissions-Policy`, and HSTS when on HTTPS.
- **Output:** the front end inserts all server text with `textContent`, never as HTML.
- **Static files:** served only from `public/`; path traversal is refused (tested). Fonts and 3D code are served from the same place, so the page loads nothing from other sites.
- **AI coach:** server side only; output is validated and replaced by a built-in hint when it fails a check. The student's question is passed as data with an instruction not to treat it as instructions.
- **No real network activity:** the simulator is pure computation over fictional data.

## Not done
No penetration test or external review has been done.

## Reporting
Open a private security advisory on the GitHub repository, or contact the team through the hackathon page. Please do not post vulnerabilities in public issues.
