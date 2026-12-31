import { describe, expect, it } from 'vitest';
import { EFFECTS } from './effects';
import { EFFECT_NAMES, render, TRACK_NAMES } from './library';
import { SAMPLE_RATE_HZ } from './synth';
import { TUNES } from './tunes';

/** The sizes agreed for the sounds, apart from the recipes, so that neither drifts unnoticed. */
const EFFECT_LIMITS = {
  pulse: [0.07, 0.12],
  trident: [0.1, 0.13],
  rail: [0.35, 0.28],
  seeker: [0.16, 0.14],
  burst: [0.2, 0.22],
  arc: [0.14, 0.14],
  beam: [0.6, 0.32],
  beamReady: [0.18, 0.16],
  weaponSwitched: [0.04, 0.1],
  hit: [0.05, 0.12],
  shellBurst: [0.25, 0.2],
  explosion: [0.4, 0.24],
  coreHit: [0.08, 0.13],
  coreHitBeam: [0.45, 0.3],
  weaponCollected: [0.4, 0.25],
  shieldCollected: [0.5, 0.22],
  playerLost: [0.9, 0.36],
  enemyWarning: [0.1, 0.12],
  enemyCharged: [0.35, 0.18],
  shotBlocked: [0.06, 0.06],
  ringBurst: [0.16, 0.12],
  webCaught: [0.4, 0.18],
  enemyMended: [0.3, 0.1],
  enemyBeamFired: [0.26, 0.22],
  waveStarted: [0.35, 0.2],
  bossArrived: [1.6, 0.28],
  bossAngered: [0.8, 0.32],
  bossPartBroken: [0.5, 0.3],
  bossDefeated: [2.2, 0.4],
} as const satisfies Record<keyof typeof EFFECTS, readonly [seconds: number, peak: number]>;
const MUSIC_PEAK = 0.3;
/** Samples are stored in 32 bits, which can round a peak up by a hair. */
const ROUNDING = 1e-6;

function peakOf(samples: Float32Array): number {
  return samples.reduce((max, sample) => Math.max(max, Math.abs(sample)), 0);
}

/** The loudness of the whole sound, to tell a real sound from one stray sample. */
function averageOf(samples: Float32Array): number {
  return Math.sqrt(samples.reduce((sum, sample) => sum + sample * sample, 0) / samples.length);
}

function largestJump(samples: Float32Array): number {
  return samples.reduce((max, sample, i) => Math.max(max, Math.abs(sample - (samples[i - 1] ?? sample))), 0);
}

/** Does the same as `toEqual`, which takes far longer than making the samples. */
function expectSameSamples(actual: Float32Array, expected: Float32Array): void {
  expect(actual).toHaveLength(expected.length);
  expect(actual.every((sample, i) => sample === expected[i])).toBe(true);
}

describe.each(EFFECT_NAMES)('effect %s', (name) => {
  const samples = render(name);
  const [seconds, peak] = EFFECT_LIMITS[name];

  it('is finite, heard, and within its peak', () => {
    expect(samples.every(Number.isFinite)).toBe(true);
    expect(peakOf(samples)).toBeLessThanOrEqual(peak + ROUNDING);
    expect(averageOf(samples)).toBeGreaterThan(peak / 20);
  });

  it('has its agreed length, and starts and ends at zero', () => {
    expect(samples).toHaveLength(Math.round(seconds * SAMPLE_RATE_HZ));
    expect(samples[0]).toBeCloseTo(0, 10);
    expect(samples.at(-1)).toBeCloseTo(0, 10);
  });

  it('comes out the same every time', () => {
    expectSameSamples(render(name), samples);
  });
});

describe.each(TRACK_NAMES)('track %s', (name) => {
  const samples = render(name);
  const { bars, beatsPerMinute, isLoop } = TUNES[name];

  it('is finite, heard, and within the peak for music', () => {
    expect(samples.every(Number.isFinite)).toBe(true);
    expect(peakOf(samples)).toBeLessThanOrEqual(MUSIC_PEAK + ROUNDING);
    expect(averageOf(samples)).toBeGreaterThan(MUSIC_PEAK / 20);
  });

  if (isLoop) {
    it('lasts for exactly its bars, with no jump where it starts again', () => {
      expect(samples).toHaveLength(Math.round((bars.length * 4 * 60 * SAMPLE_RATE_HZ) / beatsPerMinute));
      const seam = Math.abs((samples[0] ?? NaN) - (samples.at(-1) ?? NaN));
      expect(seam).toBeLessThanOrEqual(largestJump(samples));
    });
  } else {
    it('starts and ends at zero', () => {
      expect(samples[0]).toBeCloseTo(0, 10);
      expect(samples.at(-1)).toBeCloseTo(0, 10);
    });
  }

  it('comes out the same every time', () => {
    expectSameSamples(render(name), samples);
  });

  it('is written as one chord and eight valid eighth notes per bar', () => {
    for (const [chord, lead] of bars) {
      expect(chord).toMatch(/^[A-G][#b]?m?$/);
      const tokens = lead.split(' ');
      expect(tokens).toHaveLength(8);
      for (const token of tokens) expect(token).toMatch(/^([A-G][#b]?[4-6]|-|\.)$/);
    }
  });
});
