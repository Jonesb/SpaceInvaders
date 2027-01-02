import { describe, expect, it } from 'vitest';
import { hitEnemies, isPlayerHit } from './collisions';
import { openness } from './defenders';
import { NEST } from './config';
import { arcOf, headingOfLink, isHead, isInArc } from './heavies';
import { createPlayer } from './player';
import { createRun } from './step';
import { updateByKind } from './solos';
import { summariseLevel } from './summary';
import { beamAt, enemySceneWith, enemyWith, follow, inputWith, playSteps, runOf, shotWith } from './testHelpers';
import type { Enemy, Projectile, Run } from './types';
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


/** The enemies of one group after they enter, before their first step. */
function groupOf(kind: 'chain' | 'twin', yPx: number): readonly Enemy[] {
  return createWave({
    rows: [],
    flights: [],
    turretDelaysSeconds: [],
    solos: [{ kind, delaySeconds: 0, yPx }],
    fireIntervalSeconds: 1,
  }).waiting;
}

/** The enemies after each step, with only their own rules. */
function watch(start: readonly Enemy[], steps: number, player = { x: 140, y: 288 }): (readonly Enemy[])[] {
  let enemies = start;
  return Array.from({ length: steps }, () => {
    ({ enemies } = updateByKind(enemies, enemySceneWith({ enemies, player })));
    return enemies;
  });
}

function withId(enemies: readonly Enemy[] | undefined, id: number): Enemy {
  const found = enemies?.find((enemy) => enemy.id === id);
  if (found === undefined) throw new Error(`Expected enemy ${id} to be there`);
  return found;
}

describe('a chain', () => {
  /** Eight links in a row in the middle of the field. */
  const crossing = watch(groupOf('chain', 200), 300).at(-1) ?? [];

  function directionOf(link: Enemy): number {
    if (link.course.kind !== 'linked') throw new Error('Expected a link');
    return link.course.direction;
  }

  function headsIn(links: readonly Enemy[] | undefined): number[] {
    return (links ?? []).filter((link) => isHead(link, links ?? [])).map(({ id }) => id);
  }

  /** The chain just after one link is destroyed, and then after each further step. */
  function shootOut(id: number, steps = 120): (readonly Enemy[])[] {
    return watch(
      crossing.filter((link) => link.id !== id),
      steps,
    );
  }

  it('has eight links with one head, and each follows the one before it', () => {
    const links = groupOf('chain', 200);
    expect(links.map(({ course }) => course.kind === 'linked' && course.leaderId)).toEqual([
      undefined, 0, 1, 2, 3, 4, 5, 6,
    ]);
    expect(headsIn(links)).toEqual([0]);
  });

  it('moves left at 95 px/s, with every link 25 px behind the next', () => {
    const steps = watch(groupOf('chain', 200), 400);
    expect(withId(steps[59], 0).x).toBeCloseTo(1020 - 95);
    for (const links of steps.slice(60)) {
      links.slice(1).forEach((link, i) => {
        const leader = links[i];
        expect(Math.hypot((leader?.x ?? NaN) - link.x, (leader?.y ?? NaN) - link.y)).toBeCloseTo(25);
      });
    }
  });

  it('weaves up and down between the heights of a formation, and leaves on the left', () => {
    const steps = watch(groupOf('chain', 200), 60 * 15);
    const heights = steps.flat().map(({ y }) => y);
    expect(Math.min(...heights)).toBeGreaterThanOrEqual(68);
    expect(Math.max(...heights)).toBeLessThanOrEqual(476);
    expect(Math.min(...heights)).toBeLessThan(80);
    expect(Math.max(...heights)).toBeGreaterThan(464);
    expect(steps.at(-1)).toEqual([]);
    const fastest = steps.slice(1).map((links, i) => {
      const [now, before] = [links[0], steps[i]?.[0]];
      return now?.id === 0 && before !== undefined ? Math.abs(now.y - before.y) * 60 : 0;
    });
    expect(Math.max(...fastest)).toBeLessThanOrEqual(120);
    expect(Math.max(...fastest)).toBeGreaterThan(118);
  });

  it('splits in two when a link in the middle is shot out, and the rest turns the other way', () => {
    const before = directionOf(withId(crossing, 0));
    const steps = shootOut(3);
    expect(headsIn(steps[0])).toEqual([0, 4]);
    for (const id of [0, 1, 2]) expect(directionOf(withId(steps[0], id))).toBe(before);
    for (const id of [4, 5, 6, 7]) expect(directionOf(withId(steps[0], id))).toBe(-before);
    const [front, rest] = [0, 4].map((id) => withId(steps[29], id).y - withId(crossing, id).y);
    expect(Math.sign(front ?? 0)).toBe(before);
    expect(Math.sign(rest ?? 0)).toBe(-before);
    // The rest still follows its new head.
    const [head, second] = [withId(steps[29], 4), withId(steps[29], 5)];
    expect(Math.hypot(head.x - second.x, head.y - second.y)).toBeCloseTo(25);
  });

  it('gets a new head that turns the other way when its head is shot out', () => {
    const steps = shootOut(0);
    expect(headsIn(steps[0])).toEqual([1]);
    expect(headsIn(steps.at(-1))).toEqual([1]);
    expect(steps[0]?.map(directionOf)).toEqual(Array(7).fill(-directionOf(withId(crossing, 0))));
  });

  it('goes on as before when its tail is shot out', () => {
    const untouched = watch(crossing, 120).map((links) => links.slice(0, 7));
    expect(shootOut(7)).toEqual(untouched);
  });

  it('goes on the same way as its links leave at the left edge one after another', () => {
    const steps = watch(groupOf('chain', 200), 60 * 15);
    const firstLeft = steps.findIndex((links) => links.length === 7);
    const directions = steps.slice(firstLeft - 1).flatMap((links) => links.map(directionOf));
    expect(directions.length).toBeGreaterThan(7);
    expect(new Set(directions).size).toBe(1);
  });

  it('turns only once for each loss', () => {
    const directions = shootOut(0, 20).map((links) => directionOf(withId(links, 1)));
    expect(new Set(directions).size).toBe(1);
  });

  it('gives 100 points for each link, which one shot destroys', () => {
    const target = withId(crossing, 0);
    const shot = shotWith({ x: target.x - 20, y: target.y });
    const hit = hitEnemies(crossing, [shot]);
    expect(hit.points).toBe(100);
    expect(hit.enemies.map(({ id }) => id)).toEqual([1, 2, 3, 4, 5, 6, 7]);
  });

  it('points each link at the one before it, and the head along its way', () => {
    const [head, second] = [withId(crossing, 0), withId(crossing, 1)];
    expect(headingOfLink(second, crossing)).toBeCloseTo(Math.atan2(head.y - second.y, head.x - second.x));
    const next = withId(watch(crossing, 1)[0], 0);
    const heading = headingOfLink(next, crossing);
    expect(Math.tan(heading)).toBeCloseTo((next.y - head.y) / (next.x - head.x));
    expect(Math.cos(heading)).toBeLessThan(0);
  });
});

describe('the twins', () => {
  const WARNING_STEPS = 42;
  const joined = groupOf('twin', 272);

  function lastTwin(steps = 200): Enemy {
    return withId(watch(joined, steps).at(-1), 1);
  }

  it('come in together, one above the other, and sweep between x = 460 and x = 880', () => {
    const steps = watch(joined, 20 * 60).slice(90);
    for (const [upper, lower] of steps) {
      if (upper === undefined || lower === undefined) throw new Error('Expected two twins');
      expect(upper.x).toBe(lower.x);
      const gapPx = lower.y - upper.y;
      expect(gapPx).toBeGreaterThanOrEqual(92 - 1e-9);
      expect(gapPx).toBeLessThanOrEqual(172 + 1e-9);
    }
    const xs = steps.flat().map(({ x }) => x);
    expect(Math.min(...xs)).toBeCloseTo(460, 0);
    expect(Math.max(...xs)).toBeCloseTo(880, 0);
    const middles = steps.map(([upper, lower]) => ((upper?.y ?? NaN) + (lower?.y ?? NaN)) / 2);
    expect(Math.min(...middles)).toBeCloseTo(222, 0);
    expect(Math.max(...middles)).toBeCloseTo(322, 0);
  });

  it('never move faster than 420 px/s', () => {
    const steps = watch(joined, 300);
    steps.slice(1).forEach(([now], i) => {
      const before = steps[i]?.[0];
      if (now === undefined || before === undefined) throw new Error('Expected a twin');
      expect(Math.hypot(now.x - before.x, now.y - before.y)).toBeLessThanOrEqual(420 / 60 + 1e-9);
    });
  });

  it('stay inside the heights of a formation, wherever a wave puts them', () => {
    for (const yPx of [90, 460]) {
      for (const { y } of watch(groupOf('twin', yPx), 600).flat()) {
        expect(y).toBeGreaterThanOrEqual(68);
        expect(y).toBeLessThanOrEqual(476);
      }
    }
  });

  it('leave to the right together after 24 s, without their arc', () => {
    const steps = watch(joined, 24 * 60 + 400);
    expect(steps[24 * 60 - 2]?.map(({ course }) => course.kind)).toEqual(['paired', 'paired']);
    const leaving = steps[24 * 60 - 1] ?? [];
    expect(leaving.map(({ course }) => course.kind)).toEqual(['leaving', 'leaving']);
    expect(leaving.map((twin) => arcOf(twin, leaving))).toEqual([undefined, undefined]);
    expect(steps.at(-1)).toEqual([]);
  });

  describe('their arc', () => {
    const twinAt = (id: 0 | 1, x: number, y: number): Enemy =>
      enemyWith({
        id,
        kind: 'twin',
        x,
        y,
        row: id,
        course: { kind: 'paired', partnerId: 1 - id, centreYPx: 200 },
      });
    const pair = [twinAt(0, 598, 128), twinAt(1, 598, 272)];

    it('runs between their antennae, and there is only one', () => {
      expect(pair.map((twin) => arcOf(twin, pair))).toEqual([
        { from: { x: 600, y: 150 }, to: { x: 600, y: 250 } },
        undefined,
      ]);
    });

    it.each([
      ['15 px beside it', 615, 200, true],
      ['17 px beside it', 617, 200, false],
      ['15 px past its end', 600, 265, true],
      ['17 px past its end', 600, 267, false],
      ['diagonally past its end', 612, 262, false],
    ])('reaches a ship %s: %s', (_, x, y, isHit) => {
      expect(isInArc({ x, y }, { from: { x: 600, y: 150 }, to: { x: 600, y: 250 } })).toBe(isHit);
    });

    it('is measured along a slanted line too', () => {
      const arc = { from: { x: 600, y: 150 }, to: { x: 700, y: 250 } };
      expect(isInArc({ x: 660, y: 190 }, arc)).toBe(true);
      expect(isInArc({ x: 670, y: 180 }, arc)).toBe(false);
    });

    it('costs a life, unless the player has a shield', () => {
      const player = { ...createPlayer(), x: 610, y: 200 };
      expect(isPlayerHit(player, pair, [])).toBe(true);
      expect(isPlayerHit({ ...player, x: 580 }, pair, [])).toBe(false);
      expect(isPlayerHit({ ...player, shieldSeconds: 1 }, pair, [])).toBe(false);
    });

    it.each([0, 1])('goes out as soon as twin %i is destroyed', (index) => {
      const player = { ...createPlayer(), x: 610, y: 200 };
      const { x, y } = withId(pair, index);
      const shots = [0, 1, 2, 3].map((volleyId) => shotWith({ volleyId, x, y }));
      const { enemies, points } = hitEnemies(pair, shots);
      expect(points).toBe(300);
      expect(enemies).toHaveLength(1);
      expect(isPlayerHit(player, enemies, [])).toBe(false);
    });
  });

  it('the one that is left warns for 0.7 s and charges at the player at 340 px/s', () => {
    const twin = lastTwin();
    const player = { x: 140, y: 450 };
    const { path, events } = follow(twin, 60, player);
    expect(events.map(({ stepIndex, event }) => [stepIndex, event.kind])).toEqual([
      [0, 'enemyWarning'],
      [WARNING_STEPS, 'enemyCharged'],
    ]);
    const held = path.slice(0, WARNING_STEPS + 1);
    for (const { x, y } of held) expect({ x, y }).toEqual({ x: twin.x, y: twin.y });
    const { course } = path[WARNING_STEPS] ?? twin;
    if (course.kind !== 'straight') throw new Error('Expected a charge');
    const { velocityXPxPerSecond: xSpeed, velocityYPxPerSecond: ySpeed } = course;
    expect(Math.hypot(xSpeed, ySpeed)).toBeCloseTo(340);
    expect(ySpeed / xSpeed).toBeCloseTo((450 - twin.y) / (140 - twin.x));
    expect((path.at(-1)?.x ?? NaN) - twin.x).toBeCloseTo((xSpeed * 17) / 60);
  });

  it('comes back on the right at another height, and leaves after its third charge', () => {
    const { path, events, seed } = follow(lastTwin(), 60 * 30);
    const charges = events.filter(({ event }) => event.kind === 'enemyCharged');
    const warnings = events.filter(({ event }) => event.kind === 'enemyWarning');
    expect([warnings.length, charges.length]).toEqual([3, 3]);
    expect(path.length).toBeLessThan(60 * 20);
    expect(seed).not.toBe(1);
    warnings.slice(1).forEach(({ stepIndex, event }, i) => {
      if (!('y' in event)) throw new Error('Expected a place');
      expect(event.x).toBe(1020);
      expect(event.y).toBeGreaterThanOrEqual(68);
      expect(event.y).toBeLessThanOrEqual(476);
      // A tenth of a second of its warning is over by then.
      expect((charges[i + 1]?.stepIndex ?? NaN) - stepIndex).toBe(36);
    });
  });

  it.each([
    ['at the start', 140, 288],
    ['high up on the left', 110, 64],
    ['low down in the middle', 480, 512],
    ['near the right edge', 900, 300],
  ])('the one that is left crosses the field in every charge, past a player %s', (_, x, y) => {
    for (const seed of [1, 2, 3]) {
      const start = waveWith([lastTwin()]);
      let run: Run = { ...start, seed, player: { ...createPlayer(60), x, y } };
      const nearestPx = new Map<number, number>();
      for (let i = 0; i < 60 * 30 && run.enemies.length > 0; i++) {
        run = runOf(playSteps(run, inputWith(), 1).state);
        const [twin] = run.enemies;
        if (twin?.course.kind !== 'straight') continue;
        const { chargesLeft } = twin.course;
        const distancePx = Math.hypot(twin.x - x, twin.y - y);
        nearestPx.set(chargesLeft, Math.min(distancePx, nearestPx.get(chargesLeft) ?? Infinity));
      }
      expect(run.enemies).toEqual([]);
      expect([...nearestPx.keys()]).toEqual([2, 1, 0]);
      // It aims at the player, who stays where they are, so it has to go right through them.
      for (const distancePx of nearestPx.values()) expect(distancePx).toBeLessThan(6);
    }
  });

  it('are beaten one after the other', () => {
    const shotsAt = (twin: Enemy, first: number): Projectile[] =>
      [0, 1, 2, 3].map((i) => shotWith({ volleyId: first + i, x: twin.x - 40, y: twin.y }));
    const pair = watch(joined, 200).at(-1) ?? [];
    const upperGone = runOf(playSteps(waveWith(pair, shotsAt(withId(pair, 0), 0)), inputWith(), 10).state);
    expect(upperGone).toMatchObject({ score: 300, enemies: [{ id: 1, course: { kind: 'lining' } }] });
    const [last] = upperGone.enemies;
    if (last === undefined) throw new Error('Expected the other twin');
    const both = playSteps({ ...upperGone, projectiles: shotsAt(last, 4) }, inputWith(), 10);
    expect(runOf(both.state)).toMatchObject({ score: 600, enemies: [] });
  });
});
