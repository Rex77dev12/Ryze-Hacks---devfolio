// In-memory session store with expiry and a size cap. Sessions hold only
// fictional lab data, no names or accounts. Restarting the server clears them.
export function createStore({ ttlMs = 7 * 24 * 3600 * 1000, max = 5000, now = () => Date.now() } = {}) {
  const map = new Map(); // id -> { session, expiresAt, replies: Map }
  function sweep() {
    const t = now();
    for (const [id, e] of map) if (e.expiresAt <= t) map.delete(id);
  }
  return {
    ttlMs,
    get(id) {
      const e = map.get(id);
      if (!e) return null;
      if (e.expiresAt <= now()) {
        map.delete(id);
        return null;
      }
      return e.session;
    },
    put(session) {
      sweep();
      while (map.size >= max) map.delete(map.keys().next().value); // oldest first
      map.set(session.id, { session, expiresAt: now() + ttlMs, replies: new Map() });
    },
    delete(id) {
      return map.delete(id);
    },
    // Idempotency: remember the reply for each requestId (last 100 per session).
    reply(id, requestId) {
      const e = map.get(id);
      return e ? e.replies.get(requestId) : undefined;
    },
    remember(id, requestId, value) {
      const e = map.get(id);
      if (!e) return;
      e.replies.set(requestId, value);
      if (e.replies.size > 100) e.replies.delete(e.replies.keys().next().value);
    },
    size() {
      return map.size;
    },
  };
}
