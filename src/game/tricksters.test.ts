import { describe, expect, it } from 'vitest';
import { hitEnemies, isPlayerHit } from './collisions';
import { WEAPON_ORDER } from './config';
import { defenceOf } from './defenders';
import { createPlayer } from './player';
import { createRun } from './step';
import { updateByKind } from './solos';
import {
  beamAt,
  enemySceneWith,
  enemyWith,
  follow,
  inputWith,
  playSteps,
  runOf,
  shotWith,
} from './testHelpers';
import { mimicOpenness, visibility } from './tricksters';
import type { Act, Beam, Enemy, Projectile, Run, Shot } from './types';
import { createWave } from './waves';

const VISIBLE: Act = { step: 'attacking', seconds: 0.5 };
const HIDDEN: Act = { step: 'resting', seconds: 1 };
const AIM_STEPS = 36;
const ATTACK_STEPS = 66;
const HIDDEN_STEPS = 114;
const CYCLE_STEPS = AIM_STEPS + ATTACK_STEPS + HIDDEN_STEPS;

function phantomWith(changes: Partial<Enemy> = {}): Enemy {
  return enemyWith({
    kind: 'phantom',
    x: 800,
    y: 200,
    course: {
      kind: 'holding',
      holdPoint: { x: 800, y: 200 },
      stayedSeconds: 0,
      extra: { kind: 'none' },
    },
    ...changes,
  });
}

/** A wave with only one enemy. */
function waveWith(enemy: Enemy, projectiles: readonly Projectile[] = []): Run {
  const { formation } = createWave({
    rows: [],
    flights: [],
    turretDelaysSeconds: [],
    solos: [],
    fireIntervalSeconds: 1,
  });
  return {
    ...createRun(1),
    enemies: [enemy],
    projectiles,
    phase: { kind: 'wave', waveIndex: 0, formation, waiting: [] },
  };
}

describe('the cycle of a phantom', () => {
  it('shows it for 1.7 s, hides it for 1.9 s and starts again', () => {
    const steps = follow(phantomWith(), CYCLE_STEPS + 10).path.map(({ act }) => act.step);
    expect(steps.indexOf('attacking')).toBe(AIM_STEPS - 1);
    expect(steps.indexOf('resting')).toBe(AIM_STEPS + ATTACK_STEPS - 1);
    expect(steps.indexOf('waiting', AIM_STEPS + ATTACK_STEPS)).toBe(CYCLE_STEPS - 1);
  });

  it('fires two bullets at the player, 0.6 and 0.9 s after it appears', () => {
    const player = { x: 140, y: 400 };
    const { shots } = follow(phantomWith(), CYCLE_STEPS, player);
    expect(shots.map(({ stepIndex }) => stepIndex)).toEqual([AIM_STEPS - 1, AIM_STEPS + 17]);
    for (const { bullet } of shots) {
      const { x, y, velocityXPxPerSecond, velocityYPxPerSecond } = bullet;
      expect({ x, y }).toEqual({ x: 782, y: 200 });
      expect(Math.hypot(velocityXPxPerSecond, velocityYPxPerSecond)).toBeCloseTo(200);
      expect(velocityYPxPerSecond / velocityXPxPerSecond).toBeCloseTo((400 - 200) / (140 - 782));
    }
  });

  it('never fires while it is hidden', () => {
    const { path, shots } = follow(phantomWith(), 24 * 60 - 1);
    expect(shots.length).toBeGreaterThan(10);
    for (const { stepIndex } of shots) {
      const phantom = path[stepIndex];
      expect(phantom && visibility(phantom.act)).toBe(1);
      expect(phantom && defenceOf(phantom, [])).toBe('open');
    }
  });

  it('comes in at 180 px/s, and moves to another place at 170 px/s while it is hidden', () => {
    const { path } = follow(phantomWith({ x: 1020 }), 60);
    expect(path.at(-1)?.x).toBeCloseTo(840);

    const places = Array.from({ length: 20 }, (_, seed) => {
      const moves = follow(phantomWith(), CYCLE_STEPS, undefined, seed).path;
      moves.slice(1).forEach(({ x, y }, i) => {
        const before = moves[i] ?? { x: NaN, y: NaN };
        expect(Math.hypot(x - before.x, y - before.y)).toBeLessThanOrEqual(170 / 60 + 1e-9);
      });
      return moves.at(-1);
    });
    expect(new Set(places.map((place) => place?.y)).size).toBe(20);
    for (const place of places) {
      expect(place?.x).toBeGreaterThanOrEqual(640);
      expect(place?.x).toBeLessThanOrEqual(860);
      expect(place?.y).toBeGreaterThanOrEqual(68);
      expect(place?.y).toBeLessThanOrEqual(476);
    }
  });

  it('attacks from the place where it appears, no farther right than x = 800', () => {
    for (let seed = 0; seed < 20; seed++) {
      const { path } = follow(phantomWith(), CYCLE_STEPS + AIM_STEPS, undefined, seed);
      const [appeared, firing] = [path[CYCLE_STEPS - 1], path.at(-1)];
      expect(firing?.y).toBe(appeared?.y);
      expect(firing?.x).toBeCloseTo(Math.min(800, appeared?.x ?? NaN));
    }
  });

  it('ends after 24 s, when it leaves in plain sight', () => {
    // It would be hidden at that moment.
    const start = phantomWith({ act: { step: 'resting', seconds: 0 } });
    const { path } = follow(start, 24 * 60 + 200);
    const leaving = path.filter(({ course }) => course.kind === 'leaving');
    expect(leaving.length).toBeGreaterThan(20);
    expect(path.length).toBeLessThan(24 * 60 + 100);
    expect(leaving.slice(10).map((phantom) => defenceOf(phantom, []))).toEqual(leaving.slice(10).map(() => 'open'));
  });
});

describe('a hidden phantom', () => {
  it('fades away in 0.35 s, and nothing can hit it once it is fainter than 60%', () => {
    const at = (step: Act['step'], seconds: number): [number, string] => {
      const phantom = phantomWith({ act: { step, seconds } });
      return [Number(visibility(phantom.act).toFixed(2)), defenceOf(phantom, [])];
    };
    expect(at('resting', 0)).toEqual([1, 'open']);
    expect(at('resting', 0.15)).toEqual([0.63, 'open']);
    expect(at('resting', 0.17)).toEqual([0.57, 'hidden']);
    expect(at('resting', 0.35)).toEqual([0.13, 'hidden']);
    expect(at('resting', 1.8)).toEqual([0.13, 'hidden']);
    expect(at('waiting', 0)).toEqual([0.13, 'hidden']);
    expect(at('waiting', 0.1)).toEqual([0.63, 'open']);
    expect(at('waiting', 0.2)).toEqual([1, 'open']);
  });

  it.each(WEAPON_ORDER)('lets %s pass through, which hits it when it is visible', (weapon) => {
    const shot = shotWith({ weapon, x: 800, y: 200 });
    const passed = hitEnemies([phantomWith({ act: HIDDEN })], [shot]);
    expect(passed).toMatchObject({ enemies: [{ health: 2 }], hitVolleyIds: [], events: [] });
    expect(passed.projectiles).toEqual([shot]);
    expect(hitEnemies([phantomWith({ act: VISIBLE })], [shot]).hitVolleyIds).toEqual([0]);
  });

  it('is safe from the beam and from the splash of Burst', () => {
    expect(hitEnemies([phantomWith({ act: HIDDEN })], [beamAt(800, 200)])).toMatchObject({
      enemies: [{ health: 2 }],
      projectiles: [{ hitEnemyIds: [] }],
      events: [],
    });
    const neighbour = enemyWith({ id: 1, x: 780, y: 240 });
    const shell = shotWith({ weapon: 'burst', x: 780, y: 240 });
    const splashed = hitEnemies([phantomWith({ act: HIDDEN }), neighbour], [shell]);
    expect(splashed.enemies).toMatchObject([{ kind: 'phantom', health: 2 }]);
  });

  it('costs no life to touch, unlike a visible one', () => {
    const player = createPlayer();
    const touching = (act: Act): Enemy => phantomWith({ x: player.x, y: player.y, act });
    expect(isPlayerHit(player, [touching(HIDDEN)], [])).toBe(false);
    expect(isPlayerHit(player, [touching(VISIBLE)], [])).toBe(true);
  });

  it('does not attract a seeker', () => {
    const seeker = shotWith({ weapon: 'seeker', x: 400, y: 288 });
    const heightAfter = (act: Act): number | undefined =>
      runOf(playSteps(waveWith(phantomWith({ act }), [seeker]), inputWith(), 20).state).projectiles.find(
        ({ kind }) => kind === 'shot',
      )?.y;
    expect(heightAfter({ step: 'attacking', seconds: 0 })).toBeLessThan(288);
    expect(heightAfter(HIDDEN)).toBe(288);
  });
});

describe('beating a phantom', () => {
  it('works from the height at which it returns, where it stays until it fades again', () => {
    const before = waveWith(phantomWith({ act: { step: 'resting', seconds: 1.8 } }));
    const returned = runOf(playSteps(before, inputWith(), 20).state);
    const [phantom] = returned.enemies;
    if (phantom === undefined) throw new Error('Expected the phantom to be there');
    expect(defenceOf(phantom, [])).toBe('open');
    const level: Run = { ...returned, player: { ...returned.player, y: phantom.y } };
    // Long enough for two shots to arrive, and then no more.
    const { state } = playSteps(level, inputWith({ fire: true }), 75);
    expect(runOf(state)).toMatchObject({ enemies: [], score: 250 });
  });
});

describe('a dodger', () => {
  const FIRE_STEPS = 108;
  const COOLDOWN_STEPS = 72;

  function dodgerWith(changes: Partial<Enemy> = {}): Enemy {
    const { x = 800, y = 288 } = changes;
    return enemyWith({
      kind: 'dodger',
      x,
      y,
      course: {
        kind: 'holding',
        holdPoint: { x: 800, y },
        stayedSeconds: 0,
        extra: { kind: 'jets', jumpedSeconds: 1.2, direction: 1 },
      },
      ...changes,
    });
  }

  /** The heights of a dodger while the same shots stay near it. */
  function heightsNear(shots: readonly (Shot | Beam)[], steps: number, start = dodgerWith()): number[] {
    let enemies: readonly Enemy[] = [start];
    return Array.from({ length: steps }, () => {
      ({ enemies } = updateByKind(enemies, enemySceneWith({ shots })));
      return enemies[0]?.y ?? NaN;
    });
  }

  it('comes in at 200 px/s to x = 800, and fires at the player every 1.8 s', () => {
    const player = { x: 140, y: 400 };
    const { path, shots } = follow(dodgerWith({ x: 1020 }), FIRE_STEPS * 2, player);
    expect(path[59]?.x).toBeCloseTo(820);
    expect(path.at(-1)).toMatchObject({ x: 800, y: 288 });
    expect(shots.map(({ stepIndex }) => stepIndex)).toEqual([FIRE_STEPS - 1, FIRE_STEPS * 2 - 1]);
    for (const { bullet } of shots) {
      const { x, y, velocityXPxPerSecond, velocityYPxPerSecond } = bullet;
      expect({ x, y }).toEqual({ x: 778, y: 288 });
      expect(Math.hypot(velocityXPxPerSecond, velocityYPxPerSecond)).toBeCloseTo(200);
      expect(velocityYPxPerSecond / velocityXPxPerSecond).toBeCloseTo((400 - 288) / (140 - 778));
    }
  });

  it('jumps 64.5 px away from a close shot in 0.15 s, and not again for 1.2 s', () => {
    const below = shotWith({ x: 700, y: 290 });
    const heights = heightsNear([below], COOLDOWN_STEPS);
    expect(heights[8]).toBeCloseTo(288 - 64.5);
    expect(heights.at(-1)).toBeCloseTo(288 - 64.5);
    expect(heightsNear([shotWith({ x: 700, y: 286 })], 9).at(-1)).toBeCloseTo(288 + 64.5);

    // The shot follows it here, to show when it could jump again.
    let [dodger] = [dodgerWith()];
    const jumpSteps: number[] = [];
    for (let i = 0; i < COOLDOWN_STEPS * 2 + 1; i++) {
      const shot = shotWith({ x: 700, y: dodger.y });
      const [next] = updateByKind([dodger], enemySceneWith({ shots: [shot] })).enemies;
      if (next?.course.kind !== 'holding' || next.course.extra.kind !== 'jets') throw new Error('It is gone');
      if (next.course.extra.jumpedSeconds === 0) jumpSteps.push(i);
      dodger = next;
    }
    expect(jumpSteps).toEqual([0, COOLDOWN_STEPS, COOLDOWN_STEPS * 2]);
  });

  it.each([
    // A pulse is 20 x 6 px, and the beam is 140 x 36 px.
    ['a shot 129 px away', shotWith({ x: 800 - 129 - 10 }), true],
    ['a shot 131 px away', shotWith({ x: 800 - 131 - 10 }), false],
    ['a shot that would just miss it', shotWith({ x: 700, y: 288 + 25 }), true],
    ['a shot in another row', shotWith({ x: 700, y: 288 + 27 }), false],
    ['a shot that has passed it', shotWith({ x: 810 }), false],
    ['a beam 129 px away', beamAt(800 - 129 - 70, 288), true],
    ['a beam that would just miss it', beamAt(700, 288 + 40), true],
    ['a beam 131 px away', beamAt(800 - 131 - 70, 288), false],
  ])('reacts to %s: %s', (_, shot, isJump) => {
    const [y] = heightsNear([shot], 1);
    expect(y !== 288).toBe(isJump);
  });

  it('jumps back inwards near the top and bottom, and stays inside the heights of a formation', () => {
    const jumpFrom = (y: number, shotY: number): number =>
      heightsNear([shotWith({ x: 700, y: shotY })], 9, dodgerWith({ y })).at(-1) ?? NaN;
    expect(jumpFrom(117, 120)).toBeCloseTo(117 + 64.5);
    expect(jumpFrom(119, 122)).toBe(68);
    expect(jumpFrom(427, 424)).toBeCloseTo(427 - 64.5);
    expect(jumpFrom(425, 422)).toBe(476);
  });

  it('leaves to the right after 24 s', () => {
    const { path } = follow(dodgerWith(), 24 * 60 + 200);
    expect(path[24 * 60 - 2]?.course.kind).toBe('holding');
    expect(path[24 * 60 - 1]?.course.kind).toBe('leaving');
    expect(path.length).toBeLessThan(24 * 60 + 100);
  });

  it('escapes one shot, and is beaten by a second at the place where it lands', () => {
    const first = shotWith({ x: 500, y: 288, volleyId: 1 });
    const second = shotWith({ x: 400, y: 288 + 64.5, volleyId: 2 });
    const alone = runOf(playSteps(waveWith(dodgerWith(), [first]), inputWith(), 45).state);
    expect(alone.enemies).toMatchObject([{ kind: 'dodger' }]);
    const beaten = runOf(playSteps(waveWith(dodgerWith(), [first, second]), inputWith(), 45).state);
    expect(beaten).toMatchObject({ enemies: [], score: 250 });
  });
});

describe('a snare', () => {
  const WEB_STEPS = 144;
  const PLACE = { x: 780, y: 200 };

  function snareWith(changes: Partial<Enemy> = {}): Enemy {
    return enemyWith({
      kind: 'snare',
      ...PLACE,
      course: { kind: 'holding', holdPoint: PLACE, stayedSeconds: 0, extra: { kind: 'none' } },
      ...changes,
    });
  }

  it('comes straight down at 110 px/s', () => {
    const { path } = follow(snareWith({ y: -2 }), 120);
    expect(path[59]).toMatchObject({ x: 780, y: expect.closeTo(108) as number });
    expect(path.at(-1)).toMatchObject(PLACE);
  });

  it('spits a web at the player 2.4 s after it enters, and then moves to another height', () => {
    const player = { x: 140, y: 400 };
    const { path, hazards, shots } = follow(snareWith({ y: -2 }), WEB_STEPS + 1, player);
    expect(shots).toEqual([]);
    expect(hazards).toHaveLength(1);
    expect(hazards[0]?.stepIndex).toBe(WEB_STEPS - 1);
    const web = hazards[0]?.hazard;
    if (web?.kind !== 'web') throw new Error('Expected a web');
    expect(web).toMatchObject({ x: 756, y: 200 });
    expect(Math.hypot(web.velocityXPxPerSecond, web.velocityYPxPerSecond)).toBeCloseTo(170);
    expect(web.velocityYPxPerSecond / web.velocityXPxPerSecond).toBeCloseTo((400 - 200) / (140 - 756));
    expect(path.at(-1)?.y).not.toBe(200);
  });

  it('waits for as long as it needs to reach its place, between the heights of a formation', () => {
    for (let seed = 0; seed < 20; seed++) {
      const { path, hazards } = follow(snareWith(), 24 * 60 - 1, undefined, seed);
      expect(hazards.length).toBeGreaterThan(4);
      hazards.forEach(({ stepIndex }, i) => {
        const course = path[stepIndex - 1]?.course;
        if (course?.kind !== 'holding') throw new Error('Expected it to hold a place');
        expect(path[stepIndex]?.y).toBe(course.holdPoint.y);
        const before = hazards[i - 1]?.stepIndex ?? -1;
        expect(stepIndex - before).toBeGreaterThanOrEqual(WEB_STEPS);
      });
      const heights = path.map(({ y }) => y);
      expect(Math.min(...heights)).toBeGreaterThanOrEqual(68);
      expect(Math.max(...heights)).toBeLessThanOrEqual(476);
    }
  });

  it('is beaten by two hits', () => {
    const shots = [0, 1].map((i) => shotWith({ volleyId: i, x: 700 - i * 24, y: 200 }));
    const beaten = runOf(playSteps(waveWith(snareWith(), shots), inputWith(), 15).state);
    expect(beaten).toMatchObject({ enemies: [], score: 300 });
  });
});

describe('a mimic', () => {
  const WARNING_STEPS = 27;

  function mimicWith(changes: Partial<Enemy> = {}): Enemy {
    return enemyWith({ kind: 'mimic', x: 1020, y: 200, course: { kind: 'drifting' }, ...changes });
  }

  it('drifts exactly like a weapon pickup, and leaves on the left if the player keeps away', () => {
    const { path, events } = follow(mimicWith(), 700, { x: 140, y: 500 });
    const run: Run = { ...createRun(1), pickups: [{ kind: 'weapon', weapon: 'arc', x: 1020, y: 200 }] };
    const [pickup] = runOf(playSteps(run, inputWith(), 60).state).pickups;
    expect(path[59]?.x).toBeCloseTo(pickup?.x ?? NaN);
    expect(path[59]?.y).toBe(200);
    expect(path.length).toBeLessThan(600);
    expect(path.at(-1)?.x).toBeLessThan(0);
    expect(events).toEqual([]);
  });

  it('opens once the player is within 210 px, and holds still for 0.45 s', () => {
    const { path, events } = follow(mimicWith({ x: 400 }), 120, { x: 140, y: 200 });
    const opened = path.findIndex(({ act }) => act.step === 'warning');
    expect(path[opened - 1]?.x).toBeGreaterThanOrEqual(350);
    expect(path[opened]?.x).toBeLessThan(350);
    expect(events.map(({ stepIndex, event }) => [stepIndex, event.kind])).toEqual([
      [opened, 'enemyWarning'],
      [opened + WARNING_STEPS, 'enemyCharged'],
    ]);
    const held = path.slice(opened, opened + WARNING_STEPS + 1);
    expect(new Set(held.map(({ x }) => x)).size).toBe(1);
    expect(held.map(({ act }) => mimicOpenness(act))[0]).toBe(0);
    expect(mimicOpenness({ step: 'warning', seconds: 0.1 })).toBeCloseTo(0.5);
    expect(mimicOpenness({ step: 'warning', seconds: 0.2 })).toBe(1);
    expect(mimicOpenness({ step: 'attacking', seconds: 0 })).toBe(1);
  });

  it.each([
    [928, 230],
    [840, 200],
    [928, 330],
  ])('waits until it is in view to open for a player at x = %i, y = %i, and lunges past them', (x, y) => {
    let run: Run = {
      ...waveWith(mimicWith()),
      player: { ...createPlayer(60), x, y },
    };
    const opening: number[] = [];
    let nearestPx = Infinity;
    for (let i = 0; i < 600 && run.enemies.length > 0; i++) {
      run = runOf(playSteps(run, inputWith(), 1).state);
      const [mimic] = run.enemies;
      if (mimic?.act.step === 'warning') opening.push(mimic.x);
      if (mimic?.course.kind === 'straight') {
        nearestPx = Math.min(nearestPx, Math.hypot(mimic.x - x, mimic.y - y));
      }
    }
    expect(opening).toHaveLength(WARNING_STEPS);
    expect(Math.max(...opening)).toBeLessThanOrEqual(960);
    expect(nearestPx).toBeLessThan(6);
    expect(run.enemies).toEqual([]);
  });

  it('lunges at 330 px/s to where the player is then, and flies on', () => {
    const opening = mimicWith({ x: 300, act: { step: 'warning', seconds: 0 } });
    const { path } = follow(opening, 200, { x: 180, y: 290 });
    const start = path[WARNING_STEPS - 1];
    const later = path[WARNING_STEPS + 9];
    if (start === undefined || later === undefined) throw new Error('Expected the mimic to be there');
    const [xPx, yPx] = [later.x - start.x, later.y - start.y];
    expect(Math.hypot(xPx, yPx)).toBeCloseTo((330 * 10) / 60);
    expect(yPx / xPx).toBeCloseTo((290 - 200) / (180 - 300));
    expect(path.length).toBeLessThan(130);
  });

  it('is hit by shots while it is shut, unlike a real capsule', () => {
    const shots = [0, 1].map((i) => shotWith({ volleyId: i, x: 740 - i * 24, y: 200 }));
    const beaten = playSteps(waveWith(mimicWith({ x: 800 }), shots), inputWith(), 15);
    expect(runOf(beaten.state)).toMatchObject({ enemies: [], score: 350 });

    const real: Run = {
      ...createRun(1),
      projectiles: shots,
      pickups: [{ kind: 'weapon', weapon: 'arc', x: 800, y: 200 }],
    };
    const passed = runOf(playSteps(real, inputWith(), 15).state);
    expect(passed.pickups).toHaveLength(1);
    expect(passed.projectiles).toHaveLength(2);
  });

  it('gives no weapon to a player who flies into it, but costs a life', () => {
    const player = createPlayer();
    const { state, events } = playSteps(waveWith(mimicWith({ x: 400, y: player.y })), inputWith(), 120);
    expect(events.map(({ kind }) => kind)).toEqual(['enemyWarning', 'enemyCharged', 'playerLost']);
    expect(runOf(state).arsenal.owned).toEqual(['pulse']);
  });

  it('is not given away by a seeker until it opens', () => {
    const seeker = shotWith({ weapon: 'seeker', x: 300, y: 288 });
    const heightAfter = (changes: Partial<Enemy>): number | undefined =>
      runOf(playSteps(waveWith(mimicWith(changes), [seeker]), inputWith(), 10).state).projectiles.find(
        ({ kind }) => kind === 'shot',
      )?.y;
    expect(heightAfter({ x: 600 })).toBe(288);
    expect(heightAfter({ x: 600, act: { step: 'warning', seconds: 0 } })).toBeLessThan(288);
  });
});
