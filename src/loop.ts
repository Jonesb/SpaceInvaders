import { STEP_SECONDS } from './game/config';

/** A longer frame than this slows the game down instead of making it jump. */
export const MAX_FRAME_SECONDS = 0.25;

const ROUNDING_STEPS = 1e-6;

export interface Tick {
  readonly steps: number;
  /** Time too short for a step, to be carried into the next frame. */
  readonly leftoverSeconds: number;
}

export function stepsForFrame(leftoverSeconds: number, frameSeconds: number): Tick {
  const totalSeconds = leftoverSeconds + Math.min(MAX_FRAME_SECONDS, Math.max(0, frameSeconds));
  const steps = Math.floor(totalSeconds / STEP_SECONDS + ROUNDING_STEPS);
  return { steps, leftoverSeconds: Math.max(0, totalSeconds - steps * STEP_SECONDS) };
}

/** Calls `onStep` at a fixed rate, and `onFrame` once for each frame the browser shows. */
export function startLoop(onStep: () => void, onFrame: () => void): void {
  let previousMs: number | undefined;
  let leftoverSeconds = 0;

  const runFrame = (nowMs: number): void => {
    const tick = stepsForFrame(leftoverSeconds, (nowMs - (previousMs ?? nowMs)) / 1000);
    previousMs = nowMs;
    leftoverSeconds = tick.leftoverSeconds;
    for (let i = 0; i < tick.steps; i++) onStep();
    onFrame();
    requestAnimationFrame(runFrame);
  };
  requestAnimationFrame(runFrame);
}
