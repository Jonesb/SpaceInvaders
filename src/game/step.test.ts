import { describe, expect, it } from 'vitest';
import { corePlace, createBoss } from './boss';
import { BOSS_POINTS, BOSSES, FIELD, WEAPONS } from './config';
import { defenceOf } from './defenders';
import { isHead } from './heavies';
import { LEVELS, waveAt } from './levels';
import { nextRandom } from './rng';
import { createRun, createTitle, pause, step } from './step';
import { summariseLevel } from './summary';
import {
  arrived,
  bulletAt,
  deepFreeze,
  enemyWith,
  inputWith,
  playSteps,
  runOf,
  shotWith,
} from './testHelpers';
import type { Arsenal, Boss, GameEvent, GameState, Input, Run } from './types';
import { createWave } from './waves';
import type { Wave } from './waves';

const confirm = inputWith({ confirm: true });
const pressPause = inputWith({ pause: true });

const LAST_LEVEL_INDEX = LEVELS.length - 1;

function summaryAfter(run: Run): Extract<GameState, { kind: 'levelComplete' }> {
  const { state } = step({ kind: 'playing', run }, inputWith());
  if (state.kind !== 'levelComplete') throw new Error(`Expected a summary, but got ${state.kind}`);
  return state;
}

function lastLifeRun(levelIndex = 0): Run {
  const run = createRun(1, levelIndex);
  return { ...run, lives: 1, score: 700, projectiles: [bulletAt(run.player.x, run.player.y)] };
}

function beatenBossRun(levelIndex = 0): Run {
  return {
    ...createRun(1, levelIndex),
    score: 9000,
    phase: {
      kind: 'boss',
      boss: { ...createBoss('carrier'), x: BOSSES.carrier.holdXPx, health: 0 },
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
    expect(state).toMatchObject({ kind: 'levelComplete', run: { score: 9000 + BOSS_POINTS } });
    expect(events).toMatchObject([{ kind: 'bossDefeated' }]);
  });

  it('leaves the summary only on Enter, and adds its bonus once', () => {
    const summary = summaryAfter(beatenBossRun());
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
    const after = runOf(step(summary, confirm).state);
    expect(after.score).toBe(9000 + BOSS_POINTS + totalBonus);
    expect(runOf(playSteps(after, confirm, 10).state).score).toBe(after.score);
  });

  it.each([0, 1, 2, 3])('goes from the summary of level index %i to wave 1 of the next', (levelIndex) => {
    const next = runOf(step(summaryAfter(beatenBossRun(levelIndex)), confirm).state);
    expect(next).toMatchObject({
      levelIndex: levelIndex + 1,
      phase: { kind: 'intermission', secondsLeft: 2, next: { kind: 'wave', waveIndex: 0 } },
    });
    const { state, events } = playSteps(next, inputWith(), 120);
    expect(events).toEqual([{ kind: 'waveStarted', waveIndex: 0 }]);
    const { enemies, waiting } = createWave(waveAt(levelIndex + 1, 0));
    const started = runOf(state);
    if (started.phase.kind !== 'wave') throw new Error('Expected a wave');
    expect(started.enemies).toEqual(enemies);
    expect(started.phase.waiting).toEqual(waiting);
  });

  it('goes from the last summary to victory, with its bonus in the score', () => {
    const summary = summaryAfter(beatenBossRun(LAST_LEVEL_INDEX));
    const { totalBonus } = summariseLevel(summary.run);
    const { state } = step(summary, confirm);
    expect(state).toMatchObject({ kind: 'victory', score: 9000 + BOSS_POINTS + totalBonus });
    expect(step(state, inputWith()).state).toEqual(state);
  });

  it('starts a new game at level 1 from victory on Enter', () => {
    const victory: GameState = { kind: 'victory', score: 1234, seed: 77 };
    expect(step(victory, inputWith()).state).toEqual(victory);
    expect(step(victory, confirm).state).toEqual({ kind: 'playing', run: createRun(77) });
  });

  /** A ship of the formation that is about to reach the defence line. */
  function breachedRun(levelIndex: number): Run {
    const { formation } = createWave(waveAt(levelIndex, 0));
    return {
      ...createRun(1, levelIndex),
      enemies: [enemyWith({ x: FIELD.defenceLineXPx, y: 100 })],
      phase: { kind: 'wave', waveIndex: 0, formation, waiting: [] },
    };
  }

  it.each([
    ['the last life', lastLifeRun(2)],
    ['a breach', breachedRun(2)],
  ])('offers another try at the same level after losing to %s', (_, run) => {
    const lost: Run = { ...run, score: 700, arsenal: { owned: ['pulse', 'arc'], selected: 'arc' } };
    const { state } = step({ kind: 'playing', run: lost }, inputWith());
    if (state.kind !== 'gameOver') throw new Error('Expected the game to be over');
    expect(state).toMatchObject({ score: 700, levelIndex: 2 });
    expect(step(state, inputWith()).state).toEqual(state);

    const next = runOf(step(state, confirm).state);
    expect(next).toEqual(createRun(state.seed, 2));
    expect(next).toMatchObject({
      levelIndex: 2,
      lives: 3,
      score: 0,
      arsenal: { owned: ['pulse'], selected: 'pulse' },
      tally: { stepCount: 0, destroyedCount: 0 },
    });
  });
});

describe('the next level', () => {
  const pickups: Run['pickups'] = [{ kind: 'weapon', weapon: 'rail', x: 500, y: 100 }];
  const finished: Run = {
    ...beatenBossRun(),
    lives: 1,
    player: { ...createRun(1).player, x: 400, y: 100, chargedSeconds: 1, shieldSeconds: 4 },
    arsenal: { owned: ['pulse', 'trident', 'arc'], selected: 'arc' },
    projectiles: [bulletAt(700, 400), shotWith({ x: 100, y: 500 })],
    pickups,
    tally: { stepCount: 5000, hitVolleyCount: 30, missedVolleyCount: 20, destroyedCount: 70, releasedCount: 3 },
  };
  const next = runOf(step(summaryAfter(finished), confirm).state);

  it('keeps the weapons, the selected weapon and the pickups on the field', () => {
    expect(next.arsenal).toEqual(finished.arsenal);
    expect(next.pickups).toEqual(summaryAfter(finished).run.pickups);
    expect(next.pickups).toHaveLength(1);
  });

  it('puts the ship back at its start, with nothing in flight, charged or shielded', () => {
    expect(next.player).toEqual(createRun(1).player);
    expect(next).toMatchObject({ enemies: [], projectiles: [] });
    expect(playSteps(next, inputWith(), 1).events).toEqual([]);
  });

  it('starts counting from zero', () => {
    expect(next.tally).toEqual(createRun(1).tally);
  });

  it('brings lives back up to three, and leaves a player with more alone', () => {
    expect(next.lives).toBe(3);
    const rich = summaryAfter({ ...finished, lives: 5 });
    expect(runOf(step(rich, confirm).state).lives).toBe(5);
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
    expect(start).toEqual({
      stepCount: 0,
      hitVolleyCount: 0,
      missedVolleyCount: 0,
      destroyedCount: 0,
      releasedCount: 0,
    });
    const hit = fireOnce(inWave);
    expect(hit.tally).toEqual({ ...start, stepCount: 91, hitVolleyCount: 1, destroyedCount: 1 });
    expect(fireOnce(hit).tally).toEqual({
      ...start,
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
    const boss: Boss = {
      ...createBoss('carrier'),
      x: BOSSES.carrier.holdXPx,
      y: player.y - 52,
      health: 9,
      fireCooldownSeconds: 9,
    };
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

  function play(start: Run, inputs: Input[]): { states: GameState[]; events: GameEvent[] } {
    let state: GameState = deepFreeze({ kind: 'playing', run: start });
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

  const start: Run = {
    ...createRun(3),
    lives: 99,
    arsenal: { owned: ['pulse', 'trident', 'seeker', 'burst'], selected: 'trident' },
  };

  it('gives the same states and events for the same seed and inputs, and never changes its argument', () => {
    const inputs = randomInputs(3000);
    expect(play(start, inputs)).toEqual(play(start, inputs));
  });

  /** Plays with random inputs from the start of a wave made for the test. */
  function playWave(wave: Partial<Wave>, stepCount: number): { states: GameState[]; events: GameEvent[] } {
    const { enemies, waiting, formation, nextEnemyId } = createWave({
      rows: [],
      flights: [],
      turretDelaysSeconds: [],
      solos: [],
      fireIntervalSeconds: 1,
      ...wave,
    });
    const run: Run = {
      ...start,
      enemies,
      nextEnemyId,
      phase: { kind: 'wave', waveIndex: 0, formation, waiting },
    };
    const inputs = randomInputs(stepCount);
    const played = play(run, inputs);
    expect(play(run, inputs)).toEqual(played);
    return played;
  }

  it('holds for ships with a cycle of their own', () => {
    const { states, events } = playWave(
      {
        rows: [
          ['bombardier', 'brood', 'brood', 'bombardier'],
          ['bulwark', 'gap', 'gap', 'gap'],
        ],
        solos: [{ kind: 'needle', delaySeconds: 1, yPx: 100 }],
      },
      900,
    );
    const kinds = events.map(({ kind }) => kind);
    expect(kinds).toEqual(expect.arrayContaining(['enemyWarning', 'enemyCharged', 'shotBlocked']));
    const isMiteOut = (state: GameState): boolean =>
      state.kind === 'playing' && state.run.enemies.some(({ kind }) => kind === 'mite');
    expect(states.some(isMiteOut)).toBe(true);
  });

  it('holds for a cloud of mites and for skippers', () => {
    const { states } = playWave(
      {
        solos: [
          { kind: 'mite', delaySeconds: 0, yPx: 240 },
          { kind: 'skipper', delaySeconds: 1, yPx: 400 },
        ],
      },
      600,
    );
    const courses = states.flatMap((state) =>
      state.kind === 'playing' ? state.run.enemies.map(({ course }) => course.kind) : [],
    );
    expect(courses).toEqual(expect.arrayContaining(['circling', 'straight', 'jumping']));
  });

  it('holds for a pinwheel, and for mines that are laid, shot and burst', () => {
    const { states, events } = playWave(
      {
        solos: [
          { kind: 'pinwheel', delaySeconds: 0, yPx: 150 },
          { kind: 'layer', delaySeconds: 0, yPx: 200 },
          { kind: 'layer', delaySeconds: 2, yPx: 340 },
        ],
      },
      900,
    );
    expect(events.map(({ kind }) => kind)).toContain('ringBurst');
    // Only a mine makes an explosion of this size.
    expect(events).toContainEqual(expect.objectContaining({ kind: 'explosion', sizePx: 22 }));
    const bulletCounts = states.map((state) =>
      state.kind === 'playing'
        ? state.run.projectiles.filter(({ kind }) => kind === 'bullet').length
        : 0,
    );
    expect(Math.max(...bulletCounts)).toBeGreaterThan(10);
  });

  it('holds for lobbers and the shells that they throw', () => {
    const { states, events } = playWave({ rows: Array(4).fill(['drone', 'gap', 'lobber', 'lobber']) }, 900);
    const isShellOut = (state: GameState): boolean =>
      state.kind === 'playing' && state.run.projectiles.some(({ kind }) => kind === 'shell');
    expect(states.some(isShellOut)).toBe(true);
    expect(events.map(({ kind }) => kind)).toContain('ringBurst');
  });

  it('holds for dodgers, snares and their webs', () => {
    const { states } = playWave(
      {
        solos: [
          { kind: 'dodger', delaySeconds: 0, yPx: 170 },
          { kind: 'dodger', delaySeconds: 1, yPx: 400 },
          // Several, because the random shots destroy some of them early.
          ...[80, 200, 320, 440].map((yPx) => ({ kind: 'snare', delaySeconds: 0, yPx }) as const),
        ],
      },
      900,
    );
    const isWebOut = (state: GameState): boolean =>
      state.kind === 'playing' && state.run.projectiles.some(({ kind }) => kind === 'web');
    expect(states.some(isWebOut)).toBe(true);
    const dodgerHeights = states.flatMap((state) =>
      state.kind === 'playing'
        ? state.run.enemies.filter(({ kind }) => kind === 'dodger').map(({ y }) => y)
        : [],
    );
    // They change their height only when they jump.
    expect(new Set(dodgerHeights).size).toBeGreaterThan(2);
  });

  it('holds for snipers', () => {
    const { events } = playWave(
      {
        // Several, because the random shots destroy some of them early.
        solos: [80, 160, 240, 320, 400, 470].map(
          (yPx) => ({ kind: 'sniper', delaySeconds: 0, yPx }) as const,
        ),
      },
      900,
    );
    expect(events.map(({ kind }) => kind)).toContain('enemyBeamFired');
  });

  it('holds for mirrors, wardens and menders', () => {
    const { events } = playWave(
      {
        rows: [
          ['mirror', 'gap', 'bulwark', 'mirror'],
          ['gap', 'gap', 'warden', 'gap'],
          ['mirror', 'gap', 'bulwark', 'gunner'],
        ],
        solos: [200, 350].map((yPx) => ({ kind: 'mender', delaySeconds: 0, yPx }) as const),
      },
      1500,
    );
    const kinds = events.map(({ kind }) => kind);
    expect(kinds).toContain('shotBlocked');
    expect(kinds).toContain('enemyMended');
  });

  it('holds for phantoms that come and go', () => {
    const { states } = playWave(
      {
        solos: [
          { kind: 'phantom', delaySeconds: 0, yPx: 170 },
          { kind: 'phantom', delaySeconds: 1, yPx: 370 },
        ],
      },
      900,
    );
    const defences = states.flatMap((state) =>
      state.kind === 'playing' ? state.run.enemies.map((enemy) => defenceOf(enemy, state.run.enemies)) : [],
    );
    expect(new Set(defences)).toEqual(new Set(['open', 'hidden']));
  });

  it('holds for mimics that open and lunge', () => {
    const { events } = playWave(
      { solos: [150, 290, 430].map((yPx) => ({ kind: 'mimic', delaySeconds: 0, yPx }) as const) },
      600,
    );
    expect(events.map(({ kind }) => kind)).toEqual(expect.arrayContaining(['enemyWarning', 'enemyCharged']));
  });

  it('holds for a nest and the drones that it launches', () => {
    const { states } = playWave({ solos: [{ kind: 'nest', delaySeconds: 0, yPx: 440 }] }, 600);
    const isDroneOut = (state: GameState): boolean =>
      state.kind === 'playing' && state.run.enemies.some(({ course }) => course.kind === 'launched');
    expect(states.some(isDroneOut)).toBe(true);
  });

  it('holds for chains that split, and for twins and the one that is left', () => {
    const { states } = playWave(
      {
        solos: [
          // Two pairs, because the random shots can destroy both twins of a pair at once.
          ...[180, 380].map((yPx, i) => ({ kind: 'twin', delaySeconds: i * 2, yPx }) as const),
          ...[120, 270, 420].map((yPx, i) => ({ kind: 'chain', delaySeconds: i, yPx }) as const),
        ],
      },
      1500,
    );
    const enemies = states.flatMap((state) => (state.kind === 'playing' ? [state.run.enemies] : []));
    // Each of the three starts with one head.
    const headCounts = enemies.map((all) => all.filter((enemy) => enemy.kind === 'chain' && isHead(enemy, all)).length);
    expect(Math.max(...headCounts)).toBeGreaterThan(3);
    const twinCourses = enemies.flat().flatMap(({ kind, course }) => (kind === 'twin' ? [course.kind] : []));
    expect(twinCourses).toEqual(expect.arrayContaining(['paired', 'lining', 'straight']));
  });

  it.each([
    ['queen', 'enemyWarning'],
    ['stinger', 'shotBlocked'],
    ['ram', 'enemyCharged'],
    ['reaper', 'hit'],
    ['coil', 'shotBlocked'],
  ] as const)('holds for a fight with a %s', (kind, itsEvent) => {
    const inputs = randomInputs(1500);
    const phase = { kind: 'boss', boss: arrived(createBoss(kind)) } as const;
    const { states, events } = play({ ...start, phase }, inputs);
    expect(play({ ...start, phase }, inputs)).toEqual({ states, events });
    expect(events.map(({ kind: eventKind }) => eventKind)).toContain(itsEvent);
  });

  it('holds across a summary and into a level with flying ships and turrets', () => {
    const core = corePlace({ ...createBoss('carrier'), x: BOSSES.carrier.holdXPx });
    const lastHit: Run = {
      ...start,
      projectiles: [shotWith({ x: core.x - 40, y: core.y })],
      phase: { kind: 'boss', boss: { ...createBoss('carrier'), x: BOSSES.carrier.holdXPx, health: 1 } },
    };
    const inputs = [inputWith(), inputWith(), inputWith({ fire: true }), confirm, ...randomInputs(1500)];
    const { states, events } = play(lastHit, inputs);
    expect(play(lastHit, inputs)).toEqual({ states, events });

    expect(states.some(({ kind }) => kind === 'levelComplete')).toBe(true);
    const courses = states.flatMap((state) =>
      state.kind === 'playing' && state.run.levelIndex === 1
        ? state.run.enemies.map(({ course }) => course.kind)
        : [],
    );
    expect(courses).toContain('flying');
    expect(courses).toContain('ground');
  });
});
