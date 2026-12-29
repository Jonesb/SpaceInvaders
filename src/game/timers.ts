import { STEP_SECONDS } from './config';

/** Absorbs rounding, so a timer of 9 steps ends on step 9 and not step 10. */
const ROUNDING_SECONDS = 1e-9;

export function countDown(secondsLeft: number): number {
  const next = secondsLeft - STEP_SECONDS;
  return next <= ROUNDING_SECONDS ? 0 : next;
}

export function countUp(seconds: number, limitSeconds: number): number {
  const next = seconds + STEP_SECONDS;
  return next >= limitSeconds - ROUNDING_SECONDS ? limitSeconds : next;
}
