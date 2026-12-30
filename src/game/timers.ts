import { STEP_SECONDS } from './config';
import type { Act } from './types';

/** Absorbs rounding, so a timer of 9 steps ends on step 9 and not step 10. */
const ROUNDING_SECONDS = 1e-9;

export function countDown(secondsLeft: number): number {
  const next = secondsLeft - STEP_SECONDS;
  return next <= ROUNDING_SECONDS ? 0 : next;
}

/** Runs an enemy's cycle on by one step of the game. After its full length, the next step starts. */
export function tickAct(act: Act, lengthSeconds: number, next: Act['step']): Act {
  const seconds = countUp(act.seconds, lengthSeconds);
  return seconds === lengthSeconds ? { step: next, seconds: 0 } : { step: act.step, seconds };
}

/** Whether a timer that counts up reached a time in this step. */
export function hasCrossed(atSeconds: number, beforeSeconds: number, nowSeconds: number): boolean {
  const at = atSeconds - ROUNDING_SECONDS;
  return beforeSeconds < at && nowSeconds >= at;
}

/** How many whole intervals a timer that counts up has been through. */
export function intervalsIn(seconds: number, intervalSeconds: number): number {
  return Math.floor((seconds + ROUNDING_SECONDS) / intervalSeconds);
}

export function countUp(seconds: number, limitSeconds: number): number {
  const next = seconds + STEP_SECONDS;
  return next >= limitSeconds - ROUNDING_SECONDS ? limitSeconds : next;
}
