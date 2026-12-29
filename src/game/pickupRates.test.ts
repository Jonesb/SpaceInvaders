import { beforeAll, describe, expect, it } from 'vitest';
import { createRun, step } from './step';
import { createTestPlayer, SKILLS } from './testPlayers';
import type { Skill } from './testPlayers';
import type { GameState } from './types';

const RUNS = 40;
const MAX_STEPS = 10 * 60 * 60;
const TIMEOUT_MS = 120_000;

/** Plays one normal run to its end and counts the weapons collected. */
function pickupsInRun(skill: Skill, seed: number): number {
  // The player's seed differs from the game's, so that the two don't draw the same numbers.
  const chooseInput = createTestPlayer(skill, seed + 1000);
  let state: GameState = { kind: 'playing', run: createRun(seed) };
  let collected = 0;
  for (let i = 0; i < MAX_STEPS && state.kind === 'playing'; i++) {
    const result = step(state, chooseInput(state.run));
    state = result.state;
    collected += result.events.filter((event) => event.kind === 'weaponCollected').length;
  }
  return collected;
}

function averagePickups(skill: Skill): number {
  let total = 0;
  for (let seed = 1; seed <= RUNS; seed++) total += pickupsInRun(skill, seed);
  return total / RUNS;
}

describe('weapons collected per run', () => {
  const averages = { weak: NaN, average: NaN, strong: NaN };

  beforeAll(() => {
    averages.weak = averagePickups(SKILLS.weak);
    averages.average = averagePickups(SKILLS.average);
    averages.strong = averagePickups(SKILLS.strong);
  }, TIMEOUT_MS);

  it.each([
    ['weak', 0.1, 1],
    ['average', 1, 2.2],
    ['strong', 2, 3.8],
  ] as const)('with %s skill average %f to %f', (name, min, max) => {
    expect(averages[name]).toBeGreaterThanOrEqual(min);
    expect(averages[name]).toBeLessThanOrEqual(max);
  });

  it('rise with skill', () => {
    expect(averages.weak).toBeLessThan(averages.average);
    expect(averages.average).toBeLessThan(averages.strong);
  });
});
