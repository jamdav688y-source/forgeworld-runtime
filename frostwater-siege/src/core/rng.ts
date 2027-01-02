// Deterministic PRNG (mulberry32). State is a single uint32 stored inside game state.
export interface RngHolder { rng: number }
export function nextFloat(h: RngHolder): number {
  h.rng = (h.rng + 0x6d2b79f5) >>> 0;
  let t = h.rng;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
/** Integer in [0, n). */
export const nextInt = (h: RngHolder, n: number): number => Math.floor(nextFloat(h) * n);
export const pick = <T>(h: RngHolder, a: readonly T[]): T => a[nextInt(h, a.length)];
export function shuffle<T>(h: RngHolder, a: readonly T[]): T[] {
  const r = a.slice();
  for (let i = r.length - 1; i > 0; i--) { const j = nextInt(h, i + 1); [r[i], r[j]] = [r[j], r[i]]; }
  return r;
}
/** FNV-1a with a final avalanche: derive an independent seed from any parts. Without the last step, seeds differing only in a trailing digit start alike. */
export function hashSeed(...parts: (string | number)[]): number {
  let h = 0x811c9dc5;
  for (const c of parts.join('|')) { h ^= c.charCodeAt(0); h = Math.imul(h, 0x01000193); }
  h ^= h >>> 16; h = Math.imul(h, 0x85ebca6b); h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35); h ^= h >>> 16;
  return h >>> 0;
}
