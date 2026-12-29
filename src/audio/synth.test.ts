import { describe, expect, it } from 'vitest';
import { mix, SAMPLE_RATE_HZ, samplesIn } from './synth';
import type { Tone } from './synth';

const NOTE: Tone = { kind: 'tone', wave: 'sine', pitchesHz: [441], seconds: 0.1, level: 1 };

function energy(samples: Float32Array): number {
  return samples.reduce((sum, sample) => sum + Math.abs(sample), 0);
}

describe('mixing', () => {
  it('scales the result to its peak, however many voices there are', () => {
    const samples = mix([NOTE, { ...NOTE, startSeconds: 0.05 }], { seconds: 0.2, peak: 0.3, isLoop: false });
    expect(samples.reduce((max, sample) => Math.max(max, Math.abs(sample)), 0)).toBeCloseTo(0.3);
  });

  it('carries the end of a loop over to its start, and cuts it off otherwise', () => {
    const late = { ...NOTE, startSeconds: 0.45 };
    const options = { seconds: 0.5, peak: 0.3 };
    const startOf = (samples: Float32Array): Float32Array => samples.subarray(0, samplesIn(0.05));
    expect(energy(startOf(mix([late], { ...options, isLoop: true })))).toBeGreaterThan(1);
    expect(energy(startOf(mix([late], { ...options, isLoop: false })))).toBe(0);
  });

  it('refuses a sound with nothing in it', () => {
    expect(() => mix([], { seconds: 0.1, peak: 0.3, isLoop: false })).toThrow('silent');
  });
});

describe('tones', () => {
  it('have the pitch asked for', () => {
    const samples = mix([{ ...NOTE, seconds: 1 }], { seconds: 1, peak: 1, isLoop: false });
    const risingCrossings = samples.filter((sample, i) => sample >= 0 && (samples[i - 1] ?? 0) < 0).length;
    expect(Math.abs(risingCrossings - 441)).toBeLessThanOrEqual(1);
  });

  it('leave out harmonics that are too high for the sample rate', () => {
    // The second harmonic of this note doesn't fit, so only the note itself is left.
    const high = { ...NOTE, pitchesHz: [SAMPLE_RATE_HZ / 4] };
    const options = { seconds: 0.1, peak: 0.3, isLoop: false };
    expect(mix([{ ...high, wave: 'saw' }], options)).toEqual(mix([{ ...high, wave: 'sine' }], options));
  });

  it('fade in and out without a click', () => {
    const samples = mix([{ ...NOTE, pitchesHz: [4410] }], { seconds: 0.1, peak: 1, isLoop: false });
    const loudest = (edge: Float32Array): number =>
      edge.reduce((max, sample) => Math.max(max, Math.abs(sample)), 0);
    expect(loudest(samples.subarray(0, samplesIn(0.0007)))).toBeLessThan(0.3);
    expect(loudest(samples.subarray(-samplesIn(0.002)))).toBeLessThan(0.3);
  });
});
