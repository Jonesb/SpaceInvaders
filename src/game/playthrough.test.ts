import { describe, expect, it } from 'vitest';
import { corePlace } from './boss';
import { STEP_SECONDS } from './config';
import { LEVELS } from './levels';
import { createRun, step } from './step';
import { inputWith } from './testHelpers';
import { createTestPlayer, SKILLS } from './testPlayers';
import type { Skill } from './testPlayers';
import type { GameState, Input, Point, Run } from './types';

const TIMEOUT_MS = 120_000;
const STEPS_PER_MINUTE = 60 * 60;

/** Plays through every level, and presses Enter on each summary. */
function play(
  start: Run,
  chooseInput: (run: Run) => Input,
  minutes: number,
): { state: GameState; wavesStarted: number[] } {
  let state: GameState = { kind: 'playing', run: start };
  const wavesStarted: number[] = [];
  for (let i = 0; i < minutes * STEPS_PER_MINUTE; i++) {
    if (state.kind !== 'playing' && state.kind !== 'levelComplete') break;
    const input = state.kind === 'playing' ? chooseInput(state.run) : inputWith({ confirm: true });
    const result = step(state, input);
    state = result.state;
    for (const event of result.events) {
      if (event.kind === 'waveStarted') wavesStarted.push(event.waveIndex);
    }
  }
  return { state, wavesStarted };
}

/** Never dodges. It lines up with the nearest target, or with the boss core, and holds fire. */
function aimAndFire(run: Run): Input {
  const target = targetOf(run);
  if (target === undefined) return inputWith({ fire: true });
  const offsetPx = target.y - run.player.y;
  return inputWith({ fire: true, moveY: Math.abs(offsetPx) < 4 ? 0 : Math.sign(offsetPx) });
}

function targetOf(run: Run): Point | undefined {
  if (run.phase.kind === 'boss') return corePlace(run.phase.boss);
  return run.enemies
    .filter((enemy) => enemy.x > run.player.x)
    .sort((a, b) => a.x - b.x)[0];
}

describe('a whole game', () => {
  it.each([1, 2, 3])(
    'can be won within 20 minutes without dodging, given enough lives (seed %i)',
    (seed) => {
      const { state, wavesStarted } = play({ ...createRun(seed), lives: 999 }, aimAndFire, 20);
      expect(wavesStarted).toEqual(LEVELS.flatMap(() => [0, 1, 2, 3]));
      expect(state.kind).toBe('victory');
    },
    TIMEOUT_MS,
  );

  it.each([1, 2, 3])(
    'can be won with three lives by a strong player (seed %i)',
    (seed) => {
      const strongPlayer = createTestPlayer(SKILLS.strong, seed + 1000);
      const { state } = play(createRun(seed), strongPlayer, 20);
      expect(state.kind).toBe('victory');
    },
    TIMEOUT_MS,
  );

  it.each([1, 2, 3])('is lost within 3 minutes by an idle player (seed %i)', (seed) => {
    const { state } = play(createRun(seed), () => inputWith(), 3);
    expect(state.kind).toBe('gameOver');
  });
});

/** How often a formation ends the game at the defence line, in games that start at one wave. */
function breachCount(skill: Skill, levelIndex: number, waveIndex: number, gameCount: number): number {
  const isBreached = (seed: number): boolean => {
    const chooseInput = createTestPlayer(skill, seed + 1000);
    const next = { kind: 'wave', waveIndex } as const;
    let state: GameState = {
      kind: 'playing',
      run: {
        ...createRun(seed, levelIndex),
        // Enough that only the defence line can end the game.
        lives: 999,
        phase: { kind: 'intermission', secondsLeft: STEP_SECONDS, next },
      },
    };
    state = step(state, inputWith()).state;
    while (state.kind === 'playing' && state.run.phase.kind === 'wave') {
      state = step(state, chooseInput(state.run)).state;
    }
    return state.kind === 'gameOver';
  };
  return Array.from({ length: gameCount }, (_, i) => isBreached(i + 1)).filter(Boolean).length;
}

/** In how many fights, each on its own, the player loses fewer lives than a game gives. */
function survivedCount(skill: Skill, levelIndex: number, gameCount: number): number {
  const isSurvived = (seed: number): boolean => {
    const next = { kind: 'boss' } as const;
    const start: Run = {
      ...createRun(seed, levelIndex),
      phase: { kind: 'intermission', secondsLeft: STEP_SECONDS, next },
    };
    const chooseInput = createTestPlayer(skill, seed + 1000);
    let state: GameState = { kind: 'playing', run: start };
    while (state.kind === 'playing') state = step(state, chooseInput(state.run)).state;
    return state.kind !== 'gameOver';
  };
  return Array.from({ length: gameCount }, (_, i) => isSurvived(i + 1)).filter(Boolean).length;
}

it.each([
  ['stinger', 1],
  ['coil', 4],
])(
  'an average player usually survives the %s',
  (_, levelIndex) => {
    expect(survivedCount(SKILLS.average, levelIndex, 40)).toBeGreaterThanOrEqual(25);
  },
  TIMEOUT_MS,
);

it(
  'the mirrors of level 4, wave 3 rarely reach the defence line',
  () => {
    expect(breachCount(SKILLS.average, 3, 2, 60)).toBeLessThanOrEqual(1);
    expect(breachCount(SKILLS.weak, 3, 2, 60)).toBeLessThanOrEqual(6);
  },
  TIMEOUT_MS,
);
