import { beforeAll, describe, expect, it } from 'vitest';
import { createRun, step } from './step';
import { inputWith } from './testHelpers';
import { createTestPlayer, SKILLS } from './testPlayers';
import type { Skill } from './testPlayers';
import type { GameState } from './types';

const RUNS = 40;
const MAX_STEPS = 20 * 60 * 60;
const TIMEOUT_MS = 120_000;

interface Collected {
  /** In the whole game, or in level 1 if the player stops there. */
  readonly weapons: number;
  readonly levelOneWeapons: number;
  readonly levelOneShields: number;
}

type Length = 'level 1' | 'whole game';

/** Plays one game from level 1 and counts the pickups collected. */
function pickupsInGame(skill: Skill, seed: number, length: Length): Collected {
  // The player's seed differs from the game's, so that the two don't draw the same numbers.
  const chooseInput = createTestPlayer(skill, seed + 1000);
  let state: GameState = { kind: 'playing', run: createRun(seed) };
  let weapons = 0;
  let levelOneWeapons = 0;
  let levelOneShields = 0;
  for (let i = 0; i < MAX_STEPS; i++) {
    if (state.kind === 'levelComplete' && length === 'whole game') {
      state = step(state, inputWith({ confirm: true })).state;
    }
    if (state.kind !== 'playing') break;
    const isLevelOne = state.run.levelIndex === 0;
    const result = step(state, chooseInput(state.run));
    state = result.state;
    for (const event of result.events) {
      if (event.kind === 'weaponCollected') {
        weapons += 1;
        if (isLevelOne) levelOneWeapons += 1;
      }
      if (event.kind === 'shieldCollected' && isLevelOne) levelOneShields += 1;
    }
  }
  return { weapons, levelOneWeapons, levelOneShields };
}

function averagePickups(skill: Skill, length: Length): Collected {
  const games = Array.from({ length: RUNS }, (_, i) => pickupsInGame(skill, i + 1, length));
  const averageOf = (count: (game: Collected) => number): number =>
    games.reduce((total, game) => total + count(game), 0) / RUNS;
  return {
    weapons: averageOf((game) => game.weapons),
    levelOneWeapons: averageOf((game) => game.levelOneWeapons),
    levelOneShields: averageOf((game) => game.levelOneShields),
  };
}

const NOT_MEASURED: Collected = { weapons: NaN, levelOneWeapons: NaN, levelOneShields: NaN };
const averages = { weak: NOT_MEASURED, average: NOT_MEASURED, strong: NOT_MEASURED };

beforeAll(() => {
  averages.weak = averagePickups(SKILLS.weak, 'whole game');
  averages.average = averagePickups(SKILLS.average, 'whole game');
  // A strong player can own every weapon by the end, so only the first level tells anything.
  averages.strong = averagePickups(SKILLS.strong, 'level 1');
}, TIMEOUT_MS);

describe('weapons collected', () => {
  it.each([
    ['weak', 'per game', 0.1, 1],
    ['average', 'per game', 1, 3],
    ['strong', 'in level 1', 1, 2.2],
  ] as const)('with %s skill %s average %f to %f', (name, _, min, max) => {
    expect(averages[name].weapons).toBeGreaterThanOrEqual(min);
    expect(averages[name].weapons).toBeLessThanOrEqual(max);
  });

  it('rise with skill in level 1', () => {
    expect(averages.weak.levelOneWeapons).toBeLessThan(averages.average.levelOneWeapons);
    expect(averages.average.levelOneWeapons).toBeLessThan(averages.strong.levelOneWeapons);
  });
});

describe('shields collected in level 1', () => {
  it.each(['weak', 'average', 'strong'] as const)('with %s skill average 1 to 3', (name) => {
    expect(averages[name].levelOneShields).toBeGreaterThanOrEqual(1);
    expect(averages[name].levelOneShields).toBeLessThanOrEqual(3);
  });
});
