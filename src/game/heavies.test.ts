import { describe, expect, it } from 'vitest';
import { hitEnemies } from './collisions';
import { openness } from './defenders';
import { NEST } from './config';
import { createRun } from './step';
import { updateByKind } from './solos';
import { summariseLevel } from './summary';
import { enemySceneWith, enemyWith, follow, inputWith, playSteps, runOf, shotWith } from './testHelpers';
import type { Beam, Enemy, Projectile, Run } from './types';
import { createWave } from './waves';

/** A wave with nothing in it but these enemies. */
function waveWith(enemies: readonly Enemy[], projectiles: readonly Projectile[] = []): Run {
  const { formation } = createWave({
    rows: [],
    flights: [],
    turretDelaysSeconds: [],
    solos: [],
    fireIntervalSeconds: 1,
  });
  return {
    ...createRun(1),
    enemies,
    projectiles,
    nextEnemyId: 40,
    phase: { kind: 'wave', waveIndex: 0, formation, waiting: [] },
  };
}

function beamAt(x: number, y: number): Beam {
  return { kind: 'beam', volleyId: 0, x, y, hitEnemyIds: [] };
}

describe('a nest', () => {
  const SHUT_STEPS = 102;
  const OPEN_STEPS = 162;
  const CYCLE_STEPS = SHUT_STEPS + OPEN_STEPS + 18;

  function nestWith(changes: Partial<Enemy> = {}): Enemy {
    const { y = 200 } = changes;
    return enemyWith({
      kind: 'nest',
      x: 880,
      y,
      course: {
        kind: 'holding',
        holdPoint: { x: 880, y },
        stayedSeconds: 0,
        extra: { kind: 'drift', direction: 1 },
      },
      ...changes,
    });
  }

  /** The step of each launch and the drones, with the rules of the nest alone. */
  function launchesOf(start: Enemy, steps: number): { stepIndex: number; drone: Omit<Enemy, 'id'> }[] {
    let enemies: readonly Enemy[] = [start];
    return Array.from({ length: steps }, (_, stepIndex) => {
      const update = updateByKind(enemies, enemySceneWith());
      ({ enemies } = update);
      return update.released.map((drone) => ({ stepIndex, drone }));
    }).flat();
  }

  it('comes in at 300 px/s to x = 880, and drifts up and down at 28 px/s', () => {
    const { path } = follow(nestWith({ x: 1020 }), 120);
    expect(path[14]?.x).toBeCloseTo(945, 0);
    expect(path.at(-1)?.x).toBe(880);
    expect(path.at(-1)?.y).toBeCloseTo(200 + 28 * 2);
  });

  it('turns back near the top and the bottom, with all of it in the play area', () => {
    const heights = [430, 110].flatMap((y) => follow(nestWith({ y }), 23 * 60).path.map((nest) => nest.y));
    expect(Math.max(...heights)).toBe(448);
    expect(Math.min(...heights)).toBeGreaterThanOrEqual(98);
    const rising = nestWith({
      y: 110,
      course: {
        kind: 'holding',
        holdPoint: { x: 880, y: 110 },
        stayedSeconds: 0,
        extra: { kind: 'drift', direction: -1 },
      },
    });
    const { path } = follow(rising, 120);
    expect(Math.min(...path.map(({ y }) => y))).toBe(98);
    expect(path.at(-1)?.y).toBeGreaterThan(110);
  });

  it('opens its hatch over 0.4 s, which it announces, and shuts it 2.7 s later', () => {
    const { path, events } = follow(nestWith(), CYCLE_STEPS + SHUT_STEPS);
    expect(events.map(({ stepIndex, event }) => [stepIndex, event.kind])).toEqual([
      [SHUT_STEPS - 1, 'enemyWarning'],
      [CYCLE_STEPS + SHUT_STEPS - 1, 'enemyWarning'],
    ]);
    const hatchAt = (stepIndex: number): number => {
      const nest = path[stepIndex];
      return nest === undefined ? NaN : openness(nest.act, NEST);
    };
    expect(hatchAt(SHUT_STEPS - 1)).toBe(0);
    expect(hatchAt(SHUT_STEPS + 11)).toBeCloseTo(0.5);
    expect(hatchAt(SHUT_STEPS + 23)).toBeCloseTo(1);
    expect(hatchAt(SHUT_STEPS + OPEN_STEPS - 1)).toBe(1);
    expect(hatchAt(CYCLE_STEPS - 1)).toBe(0);
  });

  it('launches a drone 0.6, 1.2 and 1.8 s after the hatch starts to open, in every cycle', () => {
    const launches = launchesOf(nestWith(), CYCLE_STEPS * 2);
    const first = [36, 72, 108].map((steps) => SHUT_STEPS - 1 + steps);
    expect(launches.map(({ stepIndex }) => stepIndex)).toEqual([
      ...first,
      ...first.map((stepIndex) => stepIndex + CYCLE_STEPS),
    ]);
    launches.forEach(({ drone }, i) => {
      expect(drone).toMatchObject({ kind: 'drone', x: 846, health: 1, course: { kind: 'launched', slot: i % 3 } });
    });
  });

  it('leaves to the right after 24 s, so that it launches no more than 15 drones', () => {
    const { path } = follow(nestWith(), 24 * 60 + 200);
    expect(path[24 * 60 - 1]?.course.kind).toBe('leaving');
    expect(path.length).toBeLessThan(24 * 60 + 100);
    expect(launchesOf(nestWith(), 24 * 60 + 200)).toHaveLength(15);
  });

  it('gives its drones ids of their own, and counts them for the bonus', () => {
    // The player goes to the very top, out of the way of the drones.
    const { state } = playSteps(waveWith([nestWith()]), inputWith({ moveY: -1 }), SHUT_STEPS + 120);
    const run = runOf(state);
    expect(run.enemies.map(({ id, kind }) => [id, kind])).toEqual([
      [0, 'nest'],
      [40, 'drone'],
      [41, 'drone'],
      [42, 'drone'],
    ]);
    expect(run.nextEnemyId).toBe(43);
    expect(run.tally.releasedCount).toBe(3);
    const missingNone = { ...run, tally: { ...run.tally, releasedCount: 0 } };
    expect(summariseLevel(run).enemyCount).toBe(summariseLevel(missingNone).enemyCount + 3);
  });

  it('keeps the wave going until its drones are gone too', () => {
    const drone = enemyWith({ id: 40, x: 30, course: { kind: 'launched', slot: 1 } });
    const run = waveWith([drone]);
    const away = { ...run, player: { ...run.player, y: 480 } };
    expect(runOf(playSteps(away, inputWith(), 20).state).phase.kind).toBe('wave');
    expect(runOf(playSteps(away, inputWith(), 25).state).phase.kind).toBe('intermission');
  });

  it('gives points for each of its drones', () => {
    const drone = enemyWith({ id: 40, x: 600, course: { kind: 'launched', slot: 1 } });
    expect(hitEnemies([drone], [shotWith({ x: 600 })])).toMatchObject({ enemies: [], points: 100 });
  });

  it('loses more than half its health to one beam, and gives 1,200 points in the end', () => {
    const hit = hitEnemies([nestWith()], [beamAt(880, 200)]);
    expect(hit.enemies).toMatchObject([{ health: 6 }]);
    expect(hitEnemies(hit.enemies, [beamAt(880, 200)])).toMatchObject({ enemies: [], points: 1200 });
  });
});

describe('a drone from a nest', () => {
  function droneIn(slot: number, changes: Partial<Enemy> = {}): Enemy {
    return enemyWith({ x: 846, y: 280, course: { kind: 'launched', slot }, ...changes });
  }

  it('flies left at 130 px/s, weaves, and leaves', () => {
    const { path } = follow(droneIn(1), 600);
    expect(path[59]?.x).toBeCloseTo(846 - 130);
    const heights = path.map(({ y }) => y);
    expect(Math.max(...heights) - Math.min(...heights)).toBeGreaterThan(50);
    expect(path.length).toBeLessThan(420);
    expect(path.at(-1)?.x).toBeLessThan(0);
  });

  it('drifts apart from the two others by 22 px/s, whatever the weave', () => {
    const middle = (Math.PI * 2) / 2.4;
    const steps = Math.round(middle * 60);
    const [up, straight, down] = [0, 1, 2].map((slot) => follow(droneIn(slot), steps).path.at(-1)?.y ?? NaN);
    // After one whole weave, only the drift is left.
    expect((up ?? NaN) - 280).toBeCloseTo(-22 * middle, 0);
    expect((straight ?? NaN) - 280).toBeCloseTo(0, 0);
    expect((down ?? NaN) - 280).toBeCloseTo(22 * middle, 0);
  });

  it('stays inside the heights of a formation', () => {
    for (const [slot, y] of [[0, 80], [2, 470]] as const) {
      for (const drone of follow(droneIn(slot, { y }), 600).path) {
        expect(drone.y).toBeGreaterThanOrEqual(68);
        expect(drone.y).toBeLessThanOrEqual(476);
      }
    }
  });

  it('fires one bullet straight ahead, 1.1 s after its launch', () => {
    const { path, shots } = follow(droneIn(1), 600);
    expect(shots.map(({ stepIndex }) => stepIndex)).toEqual([65]);
    const drone = path[65];
    expect(shots[0]?.bullet).toMatchObject({
      x: (drone?.x ?? NaN) - 20,
      y: drone?.y,
      velocityXPxPerSecond: -220,
      velocityYPxPerSecond: 0,
    });
  });
});

