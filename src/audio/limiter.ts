import { STEP_SECONDS } from '../game/config';
import { EFFECTS } from './effects';
import type { EffectName } from './effects';

export const MAX_AT_ONCE = 3;

const GAP_SECONDS = 0.05;
/** These come in crowds, because one shot can set off several. */
const CROWD_GAP_SECONDS = 0.08;
const CROWD_EFFECTS: ReadonlySet<EffectName> = new Set<EffectName>([
  'explosion',
  'hit',
  'shellBurst',
  'shotBlocked',
]);

/** Repeats of a sound differ slightly in pitch, so that they don't sound mechanical. */
const PLAYBACK_RATES = [1, 0.96, 1.04] as const;

/** Absorbs rounding, so that 0.05 s is 3 steps and not 4. */
const ROUNDING_STEPS = 1e-6;

export interface EffectStart {
  readonly name: EffectName;
  readonly playbackRate: number;
}

interface History {
  readonly lastStep: number;
  readonly startCount: number;
  /** The first step at which each start is over. */
  readonly endSteps: readonly number[];
}

export interface Limiter {
  /** Counts game steps, and so stands still while a run is paused. */
  readonly step: number;
  readonly histories: ReadonlyMap<EffectName, History>;
}

export const NEW_LIMITER: Limiter = { step: 0, histories: new Map() };

/** Moves on by one step, and picks which of the wanted sounds may start in it. */
export function limitEffects(
  limiter: Limiter,
  wanted: readonly EffectName[],
): { limiter: Limiter; starts: readonly EffectStart[] } {
  const step = limiter.step + 1;
  const histories = new Map(limiter.histories);
  const starts: EffectStart[] = [];
  for (const name of new Set(wanted)) {
    const history = histories.get(name);
    const endSteps = history?.endSteps.filter((endStep) => endStep > step) ?? [];
    const isTooSoon = history !== undefined && step - history.lastStep < gapSteps(name);
    if (isTooSoon || endSteps.length >= MAX_AT_ONCE) continue;

    const startCount = history?.startCount ?? 0;
    const playbackRate = PLAYBACK_RATES[startCount % PLAYBACK_RATES.length] ?? 1;
    const lengthSteps = stepsIn(EFFECTS[name].seconds / playbackRate);
    histories.set(name, {
      lastStep: step,
      startCount: startCount + 1,
      endSteps: [...endSteps, step + lengthSteps],
    });
    starts.push({ name, playbackRate });
  }
  return { limiter: { step, histories }, starts };
}

function gapSteps(name: EffectName): number {
  return stepsIn(CROWD_EFFECTS.has(name) ? CROWD_GAP_SECONDS : GAP_SECONDS);
}

function stepsIn(seconds: number): number {
  return Math.ceil(seconds / STEP_SECONDS - ROUNDING_STEPS);
}
