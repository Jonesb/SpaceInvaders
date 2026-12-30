import { describe, expect, it } from 'vitest';
import { BOSS, WEAPONS } from './config';
import { waveAt } from './levels';
import { nextRandom } from './rng';
import { createRun, createTitle, pause, step } from './step';
import { summariseLevel } from './summary';
import { bulletAt, deepFreeze, enemyWith, inputWith, playSteps, runOf } from './testHelpers';
import type { Arsenal, GameEvent, GameState, Input, Run } from './types';
import { createWave } from './waves';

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

  it('goes from playing to the summary when the boss has no health left', () => {
    const { state, events } = step({ kind: 'playing', run: beatenBossRun() }, inputWith());
    expect(state).toMatchObject({ kind: 'levelComplete', run: { score: 9000 + BOSS.points } });
    expect(events).toMatchObject([{ kind: 'bossDefeated' }]);
  });

  it('leaves the summary only on Enter, and adds its bonus once', () => {
    const summary = step({ kind: 'playing', run: beatenBossRun() }, inputWith()).state;
    if (summary.kind !== 'levelComplete') throw new Error('Expected a summary');
    const otherKeys: Input = {
      moveX: 1,
      moveY: 1,
      fire: true,
      charge: true,
      confirm: false,
      pause: true,
      nextWeapon: true,
      previousWeapon: true,
    };
    expect(step(summary, otherKeys)).toEqual({ state: summary, events: [] });

    const { totalBonus } = summariseLevel(summary.run);
    expect(totalBonus).toBeGreaterThan(0);
    const after = step(summary, confirm).state;
    expect(after).toMatchObject({ kind: 'victory', score: 9000 + BOSS.points + totalBonus });
    expect(step(after, inputWith()).state).toEqual(after);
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

describe('the tally of a level', () => {
  const { player, tally: start } = createRun(1);
  const fire = inputWith({ fire: true });
  /** The enemy in the corner keeps the wave going. */
  const inWave: Run = {
    ...createRun(1),
    enemies: [enemyWith({ id: 1, x: 300, y: player.y }), enemyWith({ id: 2, x: 900, y: 100 })],
    phase: {
      kind: 'wave',
      waveIndex: 0,
      formation: { ...createWave(waveAt(0, 0)).formation, motion: { kind: 'arriving', distanceLeftPx: 1 } },
      waiting: [],
    },
  };
  /** Fires once, and then waits until the shot has hit something or left the field. */
  const fireOnce = (run: Run): Run =>
    runOf(playSteps(runOf(playSteps(run, fire, 1).state), inputWith(), 90).state);

  it('starts at zero and counts steps, shots and enemies destroyed', () => {
    expect(start).toEqual({ stepCount: 0, hitVolleyCount: 0, missedVolleyCount: 0, destroyedCount: 0 });
    const hit = fireOnce(inWave);
    expect(hit.tally).toEqual({ stepCount: 91, hitVolleyCount: 1, missedVolleyCount: 0, destroyedCount: 1 });
    expect(fireOnce(hit).tally).toEqual({
      stepCount: 182,
      hitVolleyCount: 1,
      missedVolleyCount: 1,
      destroyedCount: 1,
    });
  });

  it('stops while the run is paused', () => {
    const paused = pause({ kind: 'playing', run: inWave });
    let state = paused;
    for (let i = 0; i < 60; i++) state = step(state, inputWith()).state;
    expect(state).toEqual(paused);
  });

  it('leaves out shots between waves and at the carrier, but not the time', () => {
    const between: Run = {
      ...createRun(1),
      phase: { kind: 'intermission', secondsLeft: 9, next: { kind: 'wave', waveIndex: 0 } },
    };
    // The carrier drifts down, and its core lines up with the shot as the shot gets there.
    const boss = {
      x: BOSS.arrivalXPx,
      y: player.y - 52,
      health: 9,
      direction: 1,
      fireCooldownSeconds: 9,
    } as const;
    const atCarrier: Run = { ...createRun(1), phase: { kind: 'boss', boss } };
    for (const run of [between, atCarrier]) {
      expect(fireOnce(run).tally).toEqual({ ...start, stepCount: 91 });
    }
    expect(fireOnce(atCarrier).phase).toMatchObject({ boss: { health: 8 } });
  });

  it('includes the step that destroys the carrier', () => {
    const { state } = step({ kind: 'playing', run: beatenBossRun() }, inputWith());
    expect(state).toMatchObject({ kind: 'levelComplete', run: { tally: { stepCount: 1 } } });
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
