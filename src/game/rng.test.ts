import { describe, expect, it } from 'vitest';
import { nextRandom } from './rng';

function sequence(seed: number, count: number): number[] {
  const values: number[] = [];
  let currentSeed = seed;
  for (let i = 0; i < count; i++) {
    const { value, nextSeed } = nextRandom(currentSeed);
    values.push(value);
    currentSeed = nextSeed;
  }
  return values;
}

describe('nextRandom', () => {
  it('repeats the same sequence for the same seed', () => {
    expect(sequence(42, 50)).toEqual(sequence(42, 50));
  });

  it('gives different sequences for different seeds', () => {
    expect(sequence(1, 10)).not.toEqual(sequence(2, 10));
  });

  it('stays within 0 to 1 and spreads across the range', () => {
    const values = sequence(7, 10_000);
    expect(Math.min(...values)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...values)).toBeLessThan(1);
    const mean = values.reduce((sum, value) => sum + value, 0) / values.length;
    expect(mean).toBeGreaterThan(0.47);
    expect(mean).toBeLessThan(0.53);
  });
});
