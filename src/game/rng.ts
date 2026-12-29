export interface RandomResult {
  /** At least 0 and below 1. */
  value: number;
  nextSeed: number;
}

/** One step of the mulberry32 generator. The caller keeps the seed, so the rules stay pure. */
export function nextRandom(seed: number): RandomResult {
  const nextSeed = (seed + 0x6d2b79f5) >>> 0;
  let mixed = nextSeed;
  mixed = Math.imul(mixed ^ (mixed >>> 15), mixed | 1);
  mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
  return { value: ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296, nextSeed };
}
