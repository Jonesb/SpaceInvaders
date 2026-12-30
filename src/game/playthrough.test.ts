import { describe, expect, it } from 'vitest';
import { bossCore } from './boss';
import { createRun, step } from './step';
import { inputWith } from './testHelpers';
import type { GameState, Input, Point, Run } from './types';

const STEPS_PER_MINUTE = 60 * 60;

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

/** Lines up with the nearest target, or with the boss core, and holds fire. */
function aimAndFire(run: Run): Input {
  const target = targetOf(run);
  if (target === undefined) return inputWith({ fire: true });
  const offsetPx = target.y - run.player.y;
  return inputWith({ fire: true, moveY: Math.abs(offsetPx) < 4 ? 0 : Math.sign(offsetPx) });
}

function targetOf(run: Run): Point | undefined {
  if (run.phase.kind === 'boss') return bossCore(run.phase.boss);
  return run.enemies
    .filter((enemy) => enemy.x > run.player.x)
    .sort((a, b) => a.x - b.x)[0];
}

describe('a whole game', () => {
  it.each([1, 2, 3])('can be won within 10 minutes (seed %i)', (seed) => {
    const { state, wavesStarted } = play({ ...createRun(seed), lives: 99 }, aimAndFire, 10);
    expect(wavesStarted).toEqual([0, 1, 2, 3]);
    expect(state.kind).toBe('victory');
  });

  it.each([1, 2, 3])('is lost within 3 minutes by an idle player (seed %i)', (seed) => {
    const { state } = play(createRun(seed), () => inputWith(), 3);
    expect(state.kind).toBe('gameOver');
  });
});
