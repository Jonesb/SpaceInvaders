import { describe, expect, it } from 'vitest';
import type { EffectName } from './effects';
import { limitEffects, MAX_AT_ONCE, NEW_LIMITER } from './limiter';
import type { EffectStart } from './limiter';

/** Asks for the same sounds on every step, and lists what starts and when. */
function startsWithin(steps: number, wanted: readonly EffectName[]): (EffectStart & { step: number })[] {
  let limiter = NEW_LIMITER;
  const all: (EffectStart & { step: number })[] = [];
  for (let step = 0; step < steps; step++) {
    const result = limitEffects(limiter, wanted);
    limiter = result.limiter;
    all.push(...result.starts.map((start) => ({ ...start, step })));
  }
  return all;
}

describe('the gap between repeats', () => {
  it.each([
    ['pulse', 3],
    ['coreHit', 3],
    ['weaponSwitched', 3],
    ['hit', 5],
    ['explosion', 5],
    ['shellBurst', 5],
    ['shotBlocked', 5],
  ] as const)('of %s is at least %i steps', (name, gapSteps) => {
    const steps = startsWithin(gapSteps * 2 + 1, [name]).map(({ step }) => step);
    expect(steps).toEqual([0, gapSteps, gapSteps * 2]);
  });

  it('allows one start in a step, however many are wanted', () => {
    expect(startsWithin(1, ['explosion', 'explosion', 'explosion'])).toHaveLength(1);
  });

  it('does not apply between different sounds', () => {
    expect(startsWithin(1, ['pulse', 'hit', 'explosion']).map(({ name }) => name)).toEqual([
      'pulse',
      'hit',
      'explosion',
    ]);
  });
});

describe('the number at once', () => {
  it('stops at three until one of them is over', () => {
    // An explosion takes 0.4 s, which is 24 steps.
    expect(startsWithin(24, ['explosion']).map(({ step }) => step)).toEqual([0, 5, 10]);
    expect(startsWithin(25, ['explosion']).map(({ step }) => step)).toEqual([0, 5, 10, 24]);
  });

  it.each([
    ['explosion', 0.4],
    ['beam', 0.6],
    ['pulse', 0.07],
  ] as const)('of %s is never more than three, even with slower playback', (name, seconds) => {
    const starts = startsWithin(600, [name]);
    for (const { step } of starts) {
      const sounding = starts.filter(
        (other) => other.step <= step && other.step + (seconds * 60) / other.playbackRate > step,
      );
      expect(sounding.length).toBeLessThanOrEqual(MAX_AT_ONCE);
    }
  });
});

describe('repeats', () => {
  it('take turns at three playback rates, for each sound on its own', () => {
    const starts = startsWithin(10, ['pulse', 'hit']);
    const ratesOf = (wanted: EffectName): number[] =>
      starts.filter(({ name }) => name === wanted).map(({ playbackRate }) => playbackRate);
    expect(ratesOf('pulse')).toEqual([1, 0.96, 1.04, 1]);
    expect(ratesOf('hit')).toEqual([1, 0.96]);
  });
});
