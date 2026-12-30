import { describe, expect, it } from 'vitest';
import { FIELD, NEEDLE, SOLO, STEP_SECONDS } from './config';
import { updateFormation } from './formation';
import { createRun } from './step';
import { summariseLevel } from './summary';
import { enemyWith, follow, inputWith, playSteps, runOf, shotWith } from './testHelpers';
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
