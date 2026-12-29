import { describe, expect, it } from 'vitest';
import { STEP_SECONDS } from './game/config';
import { MAX_FRAME_SECONDS, stepsForFrame } from './loop';

function stepsOver(frameSeconds: number, frames: number): number {
  let leftoverSeconds = 0;
  let steps = 0;
  for (let i = 0; i < frames; i++) {
    const tick = stepsForFrame(leftoverSeconds, frameSeconds);
    steps += tick.steps;
    leftoverSeconds = tick.leftoverSeconds;
  }
  return steps;
}

describe('stepsForFrame', () => {
  it('runs one step for a frame of one step', () => {
    expect(stepsForFrame(0, STEP_SECONDS)).toEqual({ steps: 1, leftoverSeconds: 0 });
  });

  it('carries a short frame over to the next one', () => {
    const first = stepsForFrame(0, STEP_SECONDS * 0.6);
    expect(first.steps).toBe(0);
    const second = stepsForFrame(first.leftoverSeconds, STEP_SECONDS * 0.6);
    expect(second.steps).toBe(1);
    expect(second.leftoverSeconds).toBeCloseTo(STEP_SECONDS * 0.2);
  });

  it.each([30, 60, 144])('runs 60 steps a second at %i frames a second', (framesPerSecond) => {
    expect(stepsOver(1 / framesPerSecond, framesPerSecond * 10)).toBe(600);
  });

  it('caps a long frame at 0.25 s', () => {
    expect(MAX_FRAME_SECONDS).toBe(0.25);
    expect(stepsForFrame(0, 30).steps).toBe(15);
  });

  it('ignores a clock that runs backwards', () => {
    expect(stepsForFrame(0.01, -5)).toEqual({ steps: 0, leftoverSeconds: 0.01 });
  });
});
