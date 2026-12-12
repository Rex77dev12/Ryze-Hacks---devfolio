// Deterministic pseudo-random numbers for scenario generation.
// mulberry32 is a small, well-known 32-bit generator. It is NOT cryptographic:
// it only makes scenario surfaces reproducible from a seed. Seeds themselves are
// derived on the server with HMAC (see deriveSeed) so a client cannot pick them.
import { createHmac } from 'node:crypto';

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function makeRng(seed) {
  const next = mulberry32(seed);
  return {
    next,
    int(min, max) {
      return min + Math.floor(next() * (max - min + 1));
    },
    pick(list) {
      return list[Math.floor(next() * list.length)];
    },
    shuffle(list) {
      const out = list.slice();
      for (let i = out.length - 1; i > 0; i -= 1) {
        const j = Math.floor(next() * (i + 1));
        [out[i], out[j]] = [out[j], out[i]];
      }
      return out;
    },
    // Pick n distinct items.
    sample(list, n) {
      return this.shuffle(list).slice(0, n);
    },
  };
}

// Server-side seed: HMAC-SHA256(secret, parts) truncated to 32 bits.
export function deriveSeed(secret, ...parts) {
  const digest = createHmac('sha256', String(secret)).update(parts.join('|')).digest();
  return digest.readUInt32BE(0);
}
