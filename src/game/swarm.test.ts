import { describe, expect, it } from 'vitest';
import { FIELD, NEEDLE, SOLO, STEP_SECONDS } from './config';
import { updateFormation } from './formation';
import { createPlayer } from './player';
import { createRun } from './step';
import { updateByKind } from './solos';
import { summariseLevel } from './summary';
import { enemySceneWith, enemyWith, follow, inputWith, playSteps, runOf, shotWith } from './testHelpers';
import type { Followed } from './testHelpers';
import type { Act, Enemy, Run } from './types';
import { createWave } from './waves';

const PLAYER_POSITION = { x: 140, y: 288 };
const LINING_STEPS = 114;
const WARNING_STEPS = 30;

function needleWith(changes: Partial<Enemy> = {}): Enemy {
  return enemyWith({
    kind: 'needle',
    x: SOLO.enterXPx,
    course: { kind: 'lining', chargesLeft: NEEDLE.chargeCount },
    ...changes,
  });
}

function stepsWith(path: readonly Enemy[], step: Act['step']): readonly Enemy[] {
  return path.filter(({ act }) => act.step === step);
}

function eventsIn({ events }: Followed): (readonly [stepIndex: number, kind: string])[] {
  return events.map(({ stepIndex, event }) => [stepIndex, event.kind] as const);
}

describe('a needle', () => {
  it('moves to x = 860 and to the height of the player, at no more than 190 px/s', () => {
    const { path } = follow(needleWith({ y: 100 }), LINING_STEPS - 1);
    expect(path.at(-1)).toMatchObject({ x: 860, y: 288 });
    path.slice(1).forEach(({ x, y }, i) => {
      const before = path[i] ?? { x, y };
      expect(Math.hypot(x - before.x, y - before.y)).toBeLessThanOrEqual(190 / 60 + 1e-9);
    });
  });

  it.each([
    [30, 68],
    [520, 476],
  ])('stays inside the heights of a formation when the player is at y = %i', (playerY, y) => {
    const { path } = follow(needleWith({ y: 280 }), LINING_STEPS, { x: 140, y: playerY });
    expect(path.at(-1)?.y).toBe(y);
  });

  it('warns after 1.9 s and charges 0.5 s later, and announces both', () => {
    const followed = follow(needleWith(), 200);
    expect(eventsIn(followed)).toEqual([
      [LINING_STEPS - 1, 'enemyWarning'],
      [LINING_STEPS + WARNING_STEPS - 1, 'enemyCharged'],
    ]);
    expect(stepsWith(followed.path, 'warning')).toHaveLength(WARNING_STEPS);
  });

  it('holds still while it warns, and keeps its height when the player moves away', () => {
    const lined = follow(needleWith(), LINING_STEPS).path.at(-1);
    if (lined === undefined) throw new Error('Expected the needle to be there');
    const { path } = follow(lined, 60, { x: 140, y: 100 });
    for (const { x, y } of stepsWith(path, 'warning')) expect({ x, y }).toEqual({ x: 860, y: 288 });
    const charging = stepsWith(path, 'attacking');
    expect(charging.length).toBeGreaterThan(10);
    for (const { y } of charging) expect(y).toBe(288);
  });

  it('charges left at 640 px/s', () => {
    const [first, second] = stepsWith(follow(needleWith(), 200).path, 'attacking').slice(1);
    expect((first?.x ?? 0) - (second?.x ?? 0)).toBeCloseTo(640 / 60);
  });

  it.each([68, 288, 476])('lines up with a player at y = %i before every charge', (y) => {
    for (let seed = 1; seed <= 20; seed++) {
      const player = { ...createPlayer(60), y };
      const { events } = playSteps({ ...aboutToWarn(), enemies: [needleWith()], player, seed }, inputWith(), 1200);
      const charges = events.filter((event) => event.kind === 'enemyCharged');
      expect(charges).toHaveLength(3);
      for (const charge of charges) expect(charge.y).toBeCloseTo(y);
    }
  });

  it('comes back on the right at another height, and leaves after the third charge', () => {
    const { path, events, shots, seed } = follow(needleWith(), 1200);
    expect(events.filter(({ event }) => event.kind === 'enemyCharged')).toHaveLength(3);
    expect(path.length).toBeLessThan(1200);
    expect(path.at(-1)?.x).toBeLessThan(0);
    const returns = path.filter(({ x }, i) => x === SOLO.enterXPx && i > 0);
    expect(returns).toHaveLength(2);
    expect(new Set(returns.map(({ y }) => y)).size).toBe(2);
    for (const { y } of returns) {
      expect(y).toBeGreaterThanOrEqual(68);
      expect(y).toBeLessThanOrEqual(476);
    }
    expect(seed).not.toBe(1);
    // It never fires.
    expect(shots).toEqual([]);
  });
});

/** A wave with only one needle, which has already lined up with the player and is about to warn. */
function aboutToWarn(): Run {
  const { formation } = createWave({
    rows: [],
    flights: [],
    turretDelaysSeconds: [],
    solos: [],
    fireIntervalSeconds: 1,
  });
  return {
    ...createRun(1),
    enemies: [needleWith({ x: 860, act: { step: 'waiting', seconds: NEEDLE.liningSeconds - 1 / 60 } })],
    phase: { kind: 'wave', waveIndex: 0, formation, waiting: [] },
  };
}

describe('beating a needle', () => {
  /** The warning, and the time that the charge takes to cross the field. */
  const chargeSteps = WARNING_STEPS + 90;

  it('takes one step aside once the line shows', () => {
    const warned = runOf(playSteps(aboutToWarn(), inputWith(), 1).state);
    expect(warned.enemies).toMatchObject([{ act: { step: 'warning' } }]);
    const hit = playSteps(warned, inputWith(), chargeSteps);
    expect(hit.events.map(({ kind }) => kind)).toContain('playerLost');

    const aside = runOf(playSteps(warned, inputWith({ moveY: 1 }), 5).state);
    const missed = playSteps(aside, inputWith(), chargeSteps);
    expect(missed.events.map(({ kind }) => kind)).toEqual(['enemyCharged']);
  });

  it('works with one shot during the warning', () => {
    const run = aboutToWarn();
    const { state, events } = playSteps(
      { ...run, projectiles: [shotWith({ x: 600 })] },
      inputWith(),
      WARNING_STEPS,
    );
    expect(events.map(({ kind }) => kind)).toEqual(['enemyWarning', 'explosion']);
    expect(runOf(state).score).toBe(180);
  });
});

/** A wave with nothing left in it but these enemies. */
function waveWith(enemies: readonly Enemy[], changes: Partial<Run> = {}): Run {
  return { ...aboutToWarn(), enemies, nextEnemyId: 40, ...changes };
}

describe('a brood', () => {
  const brood = enemyWith({ id: 7, kind: 'brood', x: 700, y: 200, health: 1 });
  /** The step in which a shot destroys the brood. */
  const hatched = playSteps(
    waveWith([brood], { projectiles: [shotWith({ x: 690, y: 200 })] }),
    inputWith(),
    1,
  );

  it('lets out three mites when it is destroyed, each with an id of its own', () => {
    const run = runOf(hatched.state);
    expect(run.enemies).toMatchObject([
      { id: 40, kind: 'mite', health: 1, course: { kind: 'homing', velocityYPxPerSecond: -200 } },
      { id: 41, kind: 'mite', health: 1, course: { kind: 'homing', velocityYPxPerSecond: 0 } },
      { id: 42, kind: 'mite', health: 1, course: { kind: 'homing', velocityYPxPerSecond: 200 } },
    ]);
    const [above, middle, below] = run.enemies.map(({ y }) => y);
    expect(above).toBe((middle ?? 0) - 8);
    expect(below).toBe((middle ?? 0) + 8);
    expect(run).toMatchObject({
      nextEnemyId: 43,
      score: 200,
      tally: { destroyedCount: 1, releasedCount: 3 },
    });
  });

  it('lets nothing out when it is only hurt', () => {
    const run = waveWith([{ ...brood, health: 3 }], { projectiles: [shotWith({ x: 690, y: 200 })] });
    const next = runOf(playSteps(run, inputWith(), 1).state);
    expect(next.enemies).toMatchObject([{ id: 7, health: 2 }]);
    expect(next.tally.releasedCount).toBe(0);
  });

  it('protects its mites from the splash and the shots of the step that destroys it', () => {
    const projectiles = [
      shotWith({ weapon: 'burst', x: 690, y: 200 }),
      shotWith({ weapon: 'rail', x: 690, y: 200 }),
      shotWith({ x: 700, y: 200 }),
    ];
    const { state } = playSteps(waveWith([brood], { projectiles }), inputWith(), 1);
    expect(runOf(state).enemies).toHaveLength(3);
  });

  it('can lose all three mites to one later shell', () => {
    const start = runOf(hatched.state);
    const shell = shotWith({ weapon: 'burst', x: 690, y: 200 });
    const { state } = playSteps({ ...start, projectiles: [shell] }, inputWith(), 1);
    expect(runOf(state)).toMatchObject({ enemies: [], score: 350, tally: { destroyedCount: 4 } });
  });

  it('keeps its wave going until the mites are gone', () => {
    const start = runOf(hatched.state);
    // Out of reach, so that no mite costs a life.
    let run: Run = { ...start, player: { ...start.player, invulnerableSeconds: 60 } };
    let steps = 0;
    while (run.enemies.length > 0 && steps < 1200) {
      expect(run.phase.kind).toBe('wave');
      run = runOf(playSteps(run, inputWith(), 1).state);
      steps += 1;
    }
    expect(run.enemies).toEqual([]);
    expect(runOf(playSteps(run, inputWith(), 1).state).phase.kind).toBe('intermission');

    // All three got away.
    const { enemyCount, destroyedCount } = summariseLevel(run);
    const before = summariseLevel(start);
    expect({ enemyCount, destroyedCount }).toEqual({
      enemyCount: before.enemyCount,
      destroyedCount: before.destroyedCount,
    });
  });
});

describe('a homing mite', () => {
  function miteWith(changes: Partial<Enemy> = {}): Enemy {
    return enemyWith({
      kind: 'mite',
      x: 700,
      y: 200,
      course: { kind: 'homing', velocityXPxPerSecond: 80, velocityYPxPerSecond: -200 },
      ...changes,
    });
  }

  it('curves towards the player, and reaches one who keeps still', () => {
    const player = { x: 140, y: 400 };
    const { path } = follow(miteWith(), 400, player);
    expect(path[10]?.y).toBeLessThan(200);
    const nearest = Math.min(...path.map(({ x, y }) => Math.hypot(x - player.x, y - player.y)));
    expect(nearest).toBeLessThan(10);
  });

  it('flies on to the left once it is close, and leaves without turning back', () => {
    const player = { x: 400, y: 400 };
    const { path } = follow(miteWith(), 600, player);
    const passed = path.findIndex(({ x }) => x < player.x + 60);
    expect(passed).toBeGreaterThan(0);
    path.slice(passed + 1).forEach(({ x }, i) => {
      expect((path[passed + i]?.x ?? 0) - x).toBeGreaterThanOrEqual(190 * STEP_SECONDS - 1e-9);
    });
    expect(path.length).toBeLessThan(600);
    expect(path.at(-1)?.x).toBeGreaterThanOrEqual(-10);
  });

  it('stays in the play area', () => {
    const { path } = follow(miteWith({ y: 70 }), 60);
    for (const { y } of path) expect(y).toBeGreaterThanOrEqual(FIELD.playTopPx + 8);
  });

  it('takes seconds to arrive from a brood that was destroyed at long range', () => {
    const secondsUntilHit = (x: number): number => {
      const middle = { kind: 'homing', velocityXPxPerSecond: 80, velocityYPxPerSecond: 0 } as const;
      let run = waveWith([miteWith({ x, y: 288, course: middle })]);
      for (let i = 0; i < 600; i++) {
        const { state, events } = playSteps(run, inputWith(), 1);
        if (events.some(({ kind }) => kind === 'playerLost')) return i * STEP_SECONDS;
        run = runOf(state);
      }
      return Infinity;
    };
    expect(secondsUntilHit(300)).toBeLessThan(2);
    expect(secondsUntilHit(850)).toBeGreaterThan(4);
    expect(secondsUntilHit(850)).toBeLessThan(6);
  });
});

describe('a cloud of mites', () => {
  const CLOUD_Y = 240;
  const FIRST_PEEL = 180;
  const PEEL_GAP = 33;

  function newCloud(): readonly Enemy[] {
    return createWave({
      rows: [],
      flights: [],
      turretDelaysSeconds: [],
      solos: [{ kind: 'mite', delaySeconds: 0, yPx: CLOUD_Y }],
      fireIntervalSeconds: 1,
    }).waiting;
  }

  /** The cloud after each step. */
  function watch(steps: number, player = PLAYER_POSITION): (readonly Enemy[])[] {
    let enemies = newCloud();
    return Array.from({ length: steps }, () => {
      enemies = updateByKind(enemies, enemySceneWith({ player })).enemies;
      return enemies;
    });
  }

  it('drifts in and circles in place around x = 760', () => {
    // By then it has stopped drifting, and nobody has left yet.
    const circling = watch(FIRST_PEEL - 1).slice(120);
    for (const mites of circling) {
      expect(mites).toHaveLength(8);
      for (const { x, y } of mites) {
        expect(Math.abs(x - 760)).toBeLessThanOrEqual(42);
        expect(Math.abs(y - CLOUD_Y)).toBeLessThanOrEqual(52);
      }
    }
    // In the last second, each mite turns by more than a third of a circle.
    for (let slot = 0; slot < 8; slot++) {
      const [from, to] = [circling[0]?.[slot], circling.at(-1)?.[slot]];
      if (from === undefined || to === undefined) throw new Error('Expected the mite to be there');
      expect(Math.hypot(to.x - from.x, to.y - from.y)).toBeGreaterThan(50);
    }
  });

  it('loses one mite every 0.55 s from 3 s on, in order', () => {
    const steps = watch(FIRST_PEEL + 7 * PEEL_GAP);
    const leftAt = newCloud().map(({ id }) =>
      steps.findIndex((mites) => mites.find((mite) => mite.id === id)?.course.kind === 'straight'),
    );
    expect(leftAt).toEqual(leftAt.map((_, slot) => FIRST_PEEL - 1 + slot * PEEL_GAP));
  });

  it('sends each mite in a straight line at 230 px/s to where the player was', () => {
    let mites = watch(FIRST_PEEL).at(-1) ?? [];
    const [start] = mites;
    if (start?.course.kind !== 'straight') throw new Error('Expected the first mite to have left');
    const { velocityXPxPerSecond: xSpeed, velocityYPxPerSecond: ySpeed } = start.course;
    expect(Math.hypot(xSpeed, ySpeed)).toBeCloseTo(230);
    expect(ySpeed / xSpeed).toBeCloseTo((288 - start.y) / (140 - start.x));
    // The player has moved away since.
    for (let i = 0; i < 60; i++) {
      ({ enemies: mites } = updateByKind(mites, enemySceneWith({ player: { x: 140, y: 480 } })));
    }
    expect(mites[0]?.x).toBeCloseTo(start.x + xSpeed);
    expect(mites[0]?.y).toBeCloseTo(start.y + ySpeed);
  });

  it.each([
    ['left', { x: 140, y: 288 }],
    ['right', { x: 900, y: 240 }],
    ['top', { x: 760, y: 64 }],
    ['bottom', { x: 760, y: 512 }],
  ])('has gone when the player is to the %s of it', (_, player) => {
    expect(watch(800, player).at(-1)).toEqual([]);
  });

  /** From the step in which the first mite leaves. */
  function leaving(): Run {
    return waveWith(watch(FIRST_PEEL).at(-1) ?? []);
  }
  const lossesIn = (events: readonly { kind: string }[]): number =>
    events.filter(({ kind }) => kind === 'playerLost').length;

  it('is beaten by keeping on the move, and hits a player who keeps still', () => {
    const still = playSteps(leaving(), inputWith(), 240);
    expect(lossesIn(still.events)).toBe(1);

    // A wide arc: up along the left, across the top, and back down.
    let run = leaving();
    const arc = [
      [inputWith({ moveY: 1 }), 60],
      [inputWith({ moveY: -1 }), 130],
      [inputWith({ moveY: 1 }), 130],
      [inputWith({ moveY: -1 }), 130],
    ] as const;
    const events = arc.flatMap(([input, steps]) => {
      const played = playSteps(run, input, steps);
      run = runOf(played.state);
      return played.events;
    });
    expect(lossesIn(events)).toBe(0);
    expect(run.enemies.length).toBeLessThan(3);
  });

  it('is thinned out by one volley of Trident', () => {
    const start = waveWith(watch(150).at(-1) ?? []);
    const darts = [CLOUD_Y - 50, CLOUD_Y, CLOUD_Y + 50].map((y) => shotWith({ weapon: 'trident', x: 690, y }));
    const { state } = playSteps({ ...start, projectiles: darts }, inputWith(), 12);
    expect(runOf(state).enemies.length).toBeLessThanOrEqual(6);
    expect(runOf(state).score).toBeGreaterThanOrEqual(100);
  });
});

describe('a skipper', () => {
  const SIT_STEPS = 45;
  const JUMP_STEPS = 17;

  function skipperWith(changes: Partial<Enemy> = {}): Enemy {
    return enemyWith({ kind: 'skipper', x: 800, y: 288, course: { kind: 'jumping', targetYPx: 288 }, ...changes });
  }

  it('sits still for 0.75 s, jumps for 0.28 s and sits again', () => {
    const { path } = follow(skipperWith(), SIT_STEPS + JUMP_STEPS + 10);
    for (const { x, y } of path.slice(0, SIT_STEPS)) expect({ x, y }).toEqual({ x: 800, y: 288 });
    const steps = path.map(({ act }) => act.step);
    expect(steps.indexOf('attacking')).toBe(SIT_STEPS - 1);
    expect(steps.indexOf('waiting', SIT_STEPS)).toBe(SIT_STEPS + JUMP_STEPS - 1);
    const landed = path[SIT_STEPS + JUMP_STEPS - 1];
    expect(path.at(-1)).toMatchObject({ x: landed?.x, y: landed?.y });
  });

  it('jumps forward and 60 to 120 px either up or down', () => {
    const jumps = Array.from({ length: 30 }, (_, seed) => {
      const landed = follow(skipperWith(), SIT_STEPS + JUMP_STEPS, undefined, seed).path.at(-1);
      return { x: 800 - (landed?.x ?? NaN), y: (landed?.y ?? NaN) - 288 };
    });
    for (const { x, y } of jumps) {
      expect(x).toBeCloseTo((270 * JUMP_STEPS) / 60);
      expect(Math.abs(y)).toBeGreaterThanOrEqual(60);
      expect(Math.abs(y)).toBeLessThanOrEqual(120);
    }
    expect(new Set(jumps.map(({ y }) => Math.sign(y)))).toEqual(new Set([1, -1]));
  });

  it('stays inside the heights of a formation, and leaves on the left', () => {
    for (const y of [70, 470]) {
      const { path } = follow(skipperWith({ y }), 1200);
      expect(path.length).toBeLessThan(1200);
      expect(path.at(-1)?.x).toBeLessThan(60);
      for (const at of path) {
        expect(at.y).toBeGreaterThanOrEqual(68);
        expect(at.y).toBeLessThanOrEqual(476);
      }
    }
  });

  it('fires one of the drone\'s bullets straight ahead as it lands', () => {
    const { path, shots } = follow(skipperWith(), SIT_STEPS + JUMP_STEPS + 20);
    const landed = path[SIT_STEPS + JUMP_STEPS - 1];
    expect(shots).toEqual([
      {
        stepIndex: SIT_STEPS + JUMP_STEPS - 1,
        bullet: {
          kind: 'bullet',
          x: (landed?.x ?? NaN) - 18,
          y: landed?.y,
          velocityXPxPerSecond: -220,
          velocityYPxPerSecond: 0,
        },
      },
    ]);
  });

  it('holds its fire while it is still off the field', () => {
    const { path, shots } = follow(skipperWith({ x: 1040 }), SIT_STEPS + JUMP_STEPS);
    expect(path.at(-1)?.x).toBeGreaterThan(FIELD.widthPx);
    expect(shots).toEqual([]);
  });

  it('is beaten by one shot while it sits', () => {
    const start = waveWith([skipperWith()], { projectiles: [shotWith({ x: 400 })] });
    expect(runOf(playSteps(start, inputWith(), SIT_STEPS).state)).toMatchObject({ enemies: [], score: 120 });
  });

  it('is dodged by leaving the height at which it lands', () => {
    const landed = playSteps(waveWith([skipperWith({ x: 400 })]), inputWith(), SIT_STEPS + JUMP_STEPS);
    const run = runOf(landed.state);
    const [bullet] = run.projectiles;
    // Close enough for the bullet to arrive before the next jump.
    const level = { ...run, player: { ...run.player, x: 180, y: bullet?.y ?? NaN } };
    const lossesAfter = (moveY: number): number =>
      playSteps(level, inputWith({ moveY }), 40).events.filter(({ kind }) => kind === 'playerLost').length;
    expect(lossesAfter(0)).toBe(1);
    expect(lossesAfter(1)).toBe(0);
  });
});

describe('ships that enter alone', () => {
  it('wait for their delay, and then start in the next step', () => {
    const { formation, enemies, waiting } = createWave({
      rows: [],
      flights: [],
      turretDelaysSeconds: [],
      solos: [{ kind: 'needle', delaySeconds: 2, yPx: 200 }],
      fireIntervalSeconds: 1,
    });
    let scene = {
      formation,
      enemies,
      waiting,
      player: PLAYER_POSITION,
      shots: [],
      seed: 1,
      fireIntervalSeconds: 1,
      marchSpeedScale: 1,
    };
    const advance = (steps: number): void => {
      for (let i = 0; i < steps; i++) scene = { ...scene, ...updateFormation(scene) };
    };
    advance(119);
    expect(scene).toMatchObject({ enemies: [], waiting: [{ kind: 'needle', x: 1020 }] });
    advance(1);
    expect(scene).toMatchObject({ enemies: [{ kind: 'needle', act: { seconds: 0 } }], waiting: [] });
    advance(60);
    expect(scene.enemies[0]?.x).toBeLessThan(1020);
  });
});
