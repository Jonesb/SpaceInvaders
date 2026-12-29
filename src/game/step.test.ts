import { describe, expect, it } from 'vitest';
import { BOSS } from './config';
import { nextRandom } from './rng';
import { createRun, createTitle, pause, step } from './step';
import { bulletAt, deepFreeze, inputWith } from './testHelpers';
import type { GameEvent, GameState, Input, Run } from './types';

const confirm = inputWith({ confirm: true });
const pressPause = inputWith({ pause: true });

function lastLifeRun(): Run {
  const run = createRun(1);
  return { ...run, lives: 1, score: 700, projectiles: [bulletAt(run.player.x, run.player.y)] };
}

function beatenBossRun(): Run {
  return {
    ...createRun(1),
    score: 9000,
    phase: {
      kind: 'boss',
      boss: { x: BOSS.arrivalXPx, y: 288, health: 0, direction: 1, fireCooldownSeconds: 1 },
    },
  };
}

describe('screens', () => {
  it('waits on the title screen until Enter is pressed', () => {
    const title = createTitle(5);
    expect(step(title, inputWith({ fire: true })).state).toEqual(title);
    expect(step(title, confirm).state).toEqual({ kind: 'playing', run: createRun(5) });
  });

  it('goes from playing to game over when the last life is lost', () => {
    const { state } = step({ kind: 'playing', run: lastLifeRun() }, inputWith());
    expect(state).toMatchObject({ kind: 'gameOver', score: 700 });
  });

  it('goes from playing to victory when the boss has no health left', () => {
    const { state } = step({ kind: 'playing', run: beatenBossRun() }, inputWith());
    expect(state).toMatchObject({ kind: 'victory', score: 9000 + BOSS.points });
  });

  it.each(['gameOver', 'victory'] as const)('starts a fresh run from %s on Enter', (kind) => {
    const ending: GameState = { kind, score: 1234, seed: 77 };
    expect(step(ending, inputWith()).state).toEqual(ending);
    expect(step(ending, confirm).state).toEqual({ kind: 'playing', run: createRun(77) });
  });
});

describe('pausing', () => {
  const playing: GameState = { kind: 'playing', run: createRun(1) };

  it('freezes the run and resumes it unchanged', () => {
    const paused = step(playing, pressPause).state;
    expect(paused).toEqual({ kind: 'paused', run: playing.run });
    expect(step(paused, inputWith({ moveX: 1, fire: true, confirm: true })).state).toEqual(paused);
    expect(step(paused, pressPause).state).toEqual(playing);
  });

  it('only affects a run in play when asked for from outside', () => {
    expect(pause(playing).kind).toBe('paused');
    const title = createTitle(1);
    expect(pause(title)).toBe(title);
  });
});

describe('determinism', () => {
  /** Changes every 20 steps, so that charges have time to build. */
  function randomInputs(count: number): Input[] {
    const inputs: Input[] = [];
    let seed = 99;
    const chance = (): number => {
      const result = nextRandom(seed);
      seed = result.nextSeed;
      return result.value;
    };
    while (inputs.length < count) {
      const input = inputWith({
        moveX: Math.floor(chance() * 3) - 1,
        moveY: Math.floor(chance() * 3) - 1,
        fire: chance() < 0.7,
        charge: chance() < 0.4,
      });
      for (let i = 0; i < 20; i++) inputs.push(input);
    }
    return inputs;
  }

  function play(seed: number, inputs: Input[]): { states: GameState[]; events: GameEvent[] } {
    let state: GameState = deepFreeze({ kind: 'playing', run: { ...createRun(seed), lives: 99 } });
    const states: GameState[] = [];
    const events: GameEvent[] = [];
    for (const input of inputs) {
      const result = step(state, input);
      state = deepFreeze(result.state);
      states.push(state);
      events.push(...result.events);
    }
    return { states, events };
  }

  it('gives the same states and events for the same seed and inputs, and never changes its argument', () => {
    const inputs = randomInputs(3000);
    expect(play(3, inputs)).toEqual(play(3, inputs));
  });
});
