import { beforeAll, describe, expect, it } from 'vitest';
import { createRun, step } from './step';
import { createTestPlayer, SKILLS } from './testPlayers';
import type { Skill } from './testPlayers';
import type { GameState } from './types';

const RUNS = 40;
const MAX_STEPS = 10 * 60 * 60;
const TIMEOUT_MS = 120_000;

interface Collected {
  readonly weapons: number;
  readonly shields: number;
}

/** Plays one normal run to its end and counts the pickups collected. */
function pickupsInRun(skill: Skill, seed: number): Collected {
  // The player's seed differs from the game's, so that the two don't draw the same numbers.
  const chooseInput = createTestPlayer(skill, seed + 1000);
  let state: GameState = { kind: 'playing', run: createRun(seed) };
  let weapons = 0;
  let shields = 0;
  for (let i = 0; i < MAX_STEPS && state.kind === 'playing'; i++) {
    const result = step(state, chooseInput(state.run));
    state = result.state;
    for (const event of result.events) {
      if (event.kind === 'weaponCollected') weapons += 1;
      if (event.kind === 'shieldCollected') shields += 1;
    }
  }
  return { weapons, shields };
}

function averagePickups(skill: Skill): Collected {
  let weapons = 0;
  let shields = 0;
  for (let seed = 1; seed <= RUNS; seed++) {
    const collected = pickupsInRun(skill, seed);
    weapons += collected.weapons;
    shields += collected.shields;
  }
  return { weapons: weapons / RUNS, shields: shields / RUNS };
}

const NOT_MEASURED: Collected = { weapons: NaN, shields: NaN };
const averages = { weak: NOT_MEASURED, average: NOT_MEASURED, strong: NOT_MEASURED };

beforeAll(() => {
  averages.weak = averagePickups(SKILLS.weak);
  averages.average = averagePickups(SKILLS.average);
  averages.strong = averagePickups(SKILLS.strong);
}, TIMEOUT_MS);

describe('weapons collected per run', () => {
  it.each([
    ['weak', 0.1, 1],
    ['average', 1, 2.2],
    ['strong', 2, 3.8],
  ] as const)('with %s skill average %f to %f', (name, min, max) => {
    expect(averages[name].weapons).toBeGreaterThanOrEqual(min);
    expect(averages[name].weapons).toBeLessThanOrEqual(max);
  });

  it('rise with skill', () => {
    expect(averages.weak.weapons).toBeLessThan(averages.average.weapons);
    expect(averages.average.weapons).toBeLessThan(averages.strong.weapons);
  });
});

describe('shields collected per run', () => {
  it.each(['weak', 'average', 'strong'] as const)('with %s skill average 1 to 3', (name) => {
    expect(averages[name].shields).toBeGreaterThanOrEqual(1);
    expect(averages[name].shields).toBeLessThanOrEqual(3);
  });
});
