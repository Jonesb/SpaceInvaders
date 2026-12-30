import { describe, expect, it } from 'vitest';
import { BOSS, WEAPONS } from './config';
import { nextRandom } from './rng';
import { createRun, createTitle, pause, step } from './step';
import { bulletAt, deepFreeze, inputWith, playSteps, runOf } from './testHelpers';
import type { Arsenal, GameEvent, GameState, Input, Run } from './types';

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

describe('weapons', () => {
  const fire = inputWith({ fire: true });
  const arsenal: Arsenal = { owned: ['pulse', 'rail', 'arc'], selected: 'rail' };
  const armed: Run = { ...createRun(1), arsenal };

  it('switches before firing, so a shot comes from the weapon just selected', () => {
    const { state } = playSteps(armed, inputWith({ fire: true, nextWeapon: true }), 1);
    expect(runOf(state)).toMatchObject({
      arsenal: { selected: 'arc' },
      projectiles: [{ weapon: 'arc' }],
    });
    const back = playSteps(runOf(state), inputWith({ previousWeapon: true }), 1).state;
    expect(runOf(back).arsenal.selected).toBe('rail');
  });

  it('announces a switch before the shot that follows it', () => {
    const { events } = playSteps(armed, inputWith({ fire: true, nextWeapon: true }), 1);
    expect(events).toMatchObject([
      { kind: 'weaponSwitched', weapon: 'arc' },
      { kind: 'shotFired', weapon: 'arc' },
    ]);
  });

  it('announces no switch when the selection stays the same', () => {
    const next = inputWith({ nextWeapon: true });
    expect(playSteps(createRun(1), next, 1).events).toEqual([]);
    expect(playSteps(armed, inputWith({ nextWeapon: true, previousWeapon: true }), 1).events).toEqual([]);
    expect(playSteps(armed, inputWith(), 5).events).toEqual([]);
  });

  it('names the weapon that fired on the step that loses it', () => {
    const { x, y } = armed.player;
    const { events } = playSteps({ ...armed, projectiles: [bulletAt(x, y)] }, fire, 1);
    expect(events).toMatchObject([{ kind: 'shotFired', weapon: 'rail' }, { kind: 'playerLost' }]);
  });

  it('gives every trigger pull its own volley', () => {
    const { state } = playSteps({ ...armed, arsenal: { ...arsenal, selected: 'pulse' } }, fire, 19);
    expect(runOf(state).projectiles).toMatchObject([{ volleyId: 0 }, { volleyId: 1 }, { volleyId: 2 }]);
  });

  it('does not allow an early shot by switching after a rail gun shot', () => {
    const fired = runOf(playSteps(armed, fire, 1).state);
    const switched = runOf(playSteps(fired, inputWith({ fire: true, nextWeapon: true }), 1).state);
    const waitSteps = Math.round(WEAPONS.rail.intervalSeconds * 60);

    const early = playSteps(switched, fire, waitSteps - 2);
    expect(early.events).toEqual([]);
    const { events } = playSteps(runOf(early.state), fire, 1);
    expect(events.map((event) => event.kind)).toEqual(['shotFired']);
  });

  it.each([
    ['only the selected weapon', 'rail', ['pulse', 'arc']],
    ['nothing with pulse selected', 'pulse', ['pulse', 'rail', 'arc']],
  ] as const)('losing a life costs %s', (_, selected, owned) => {
    const { x, y } = armed.player;
    const hit: Run = { ...armed, arsenal: { ...arsenal, selected }, projectiles: [bulletAt(x, y)] };
    const { state } = step({ kind: 'playing', run: hit }, inputWith());
    expect(runOf(state)).toMatchObject({ lives: 2, arsenal: { owned, selected: 'pulse' } });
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
      const nextWeapon = chance() < 0.4;
      const previousWeapon = chance() < 0.2;
      inputs.push({ ...input, nextWeapon, previousWeapon });
      for (let i = 1; i < 20; i++) inputs.push(input);
    }
    return inputs;
  }

  function play(seed: number, inputs: Input[]): { states: GameState[]; events: GameEvent[] } {
    let state: GameState = deepFreeze({
      kind: 'playing',
      run: {
        ...createRun(seed),
        lives: 99,
        arsenal: { owned: ['pulse', 'trident', 'seeker', 'burst'], selected: 'trident' },
      },
    });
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
