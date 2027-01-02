import { describe, expect, it } from 'vitest';
import { isPlayerHit } from './collisions';
import { LOBBER } from './config';
import { updateFormation } from './formation';
import type { FormationScene, FormationUpdate } from './formation';
import { lobShell } from './hazards';
import { createPlayer } from './player';
import { moveProjectiles } from './projectiles';
import { lineOfFire } from './shooters';
import { updateByKind } from './solos';
import { createRun } from './step';
import { enemySceneWith, enemyWith, follow, inputWith, playSteps, runOf, shotWith } from './testHelpers';
import type { Enemy, Input, Player, Point, Projectile, Run } from './types';
import { createWave } from './waves';

function sceneOf(rows: Parameters<typeof createWave>[0]['rows']): FormationScene {
  const { enemies, waiting, formation } = createWave({
    rows,
    flights: [],
    turretDelaysSeconds: [],
    solos: [],
    fireIntervalSeconds: 1,
  });
  return {
    enemies,
    waiting,
    formation,
    player: { x: 140, y: 288 },
    shots: [],
    seed: 1,
    fireIntervalSeconds: 1,
    marchSpeedScale: 1,
  };
}

function advance(start: FormationScene, steps: number): FormationUpdate[] {
  let scene = start;
  return Array.from({ length: steps }, () => {
    const update = updateFormation(scene);
    scene = { ...scene, ...update };
    return update;
  });
}

describe('a bombardier', () => {
  const bombardier = enemyWith({ kind: 'bombardier', x: 700, y: 200 });

  it('waits 1.6 s, swells for 0.55 s, fires, rests for 0.6 s and starts again', () => {
    const { path, events, shots } = follow(bombardier, 96 + 33 + 36 + 96);
    const stepsOf = path.map(({ act }) => act.step);
    expect(stepsOf.indexOf('warning')).toBe(95);
    expect(stepsOf.indexOf('resting')).toBe(95 + 33);
    expect(stepsOf.indexOf('waiting', 95 + 33)).toBe(95 + 33 + 36);
    expect(events).toEqual(
      [95, 95 + 33 + 36 + 96].map((stepIndex) => ({
        stepIndex,
        event: { kind: 'enemyWarning', x: 700, y: 200 },
      })),
    );
    expect(shots.map(({ stepIndex }) => stepIndex)).toEqual(Array(5).fill(95 + 33));
  });

  it('fires 5 bullets 15 degrees apart to the left, at 220 px/s from its horn', () => {
    const bullets = follow(bombardier, 96 + 33).shots.map(({ bullet }) => bullet);
    expect(bullets).toHaveLength(5);
    bullets.forEach(({ x, y, velocityXPxPerSecond, velocityYPxPerSecond }, i) => {
      expect({ x, y }).toEqual({ x: 674, y: 200 });
      expect(Math.hypot(velocityXPxPerSecond, velocityYPxPerSecond)).toBeCloseTo(220);
      const degrees = (Math.atan2(-velocityYPxPerSecond, -velocityXPxPerSecond) * 180) / Math.PI;
      expect(degrees).toBeCloseTo(-30 + i * 15);
    });
  });

  it('starts its cycle when the formation has arrived, and marches with it', () => {
    const updates = advance(sceneOf([['bombardier', 'gap', 'gap', 'gap']]), 240);
    const arrival = updates.findIndex(({ formation }) => formation.motion.kind === 'marching');
    const warning = updates.findIndex(({ events }) => events.length > 0);
    expect(arrival).toBeGreaterThan(0);
    expect(warning).toBe(arrival + 95);
    const ys = updates.slice(arrival).map(({ enemies }) => enemies[0]?.y);
    expect(new Set(ys).size).toBeGreaterThan(100);
  });

  it('takes turns with its neighbours, half a second apart', () => {
    const updates = advance(sceneOf([['bombardier', 'bombardier', 'bombardier', 'gap']]), 300);
    const volleys = updates.flatMap(({ bullets }, i) => (bullets.length === 5 ? [i] : []));
    const [first = NaN] = volleys;
    expect(volleys).toEqual([first, first + 30, first + 60]);
  });

  it('leaves the ordinary fire of its row to the ship behind', () => {
    const updates = advance(sceneOf([['bombardier', 'drone', 'gap', 'gap']]), 160);
    const single = updates.flatMap(({ bullets, enemies }) =>
      bullets.length === 1 ? [{ bullet: bullets[0], drone: enemies[1] }] : [],
    );
    expect(single.length).toBeGreaterThan(0);
    for (const { bullet, drone } of single) expect(bullet?.x).toBeCloseTo(drone?.x ?? NaN);
  });
});

describe('beating the fan of a bombardier', () => {
  /** Whether a ship that holds this position is hit by one fan. */
  function isHitAt({ x, y }: Point): boolean {
    const run = createRun(1);
    const { shots } = follow(enemyWith({ kind: 'bombardier', x: 700, y: 288 }), 96 + 33);
    const start: Run = {
      ...run,
      player: { ...run.player, x, y },
      projectiles: shots.map(({ bullet }) => bullet),
      phase: { kind: 'intermission', secondsLeft: 9, next: { kind: 'boss' } },
    };
    return playSteps(start, inputWith(), 300).events.some(({ kind }) => kind === 'playerLost');
  }

  it('is possible from far away, where the gaps are wide', () => {
    expect(isHitAt({ x: 140, y: 288 })).toBe(true);
    expect(isHitAt({ x: 140, y: 288 + 70 })).toBe(false);
  });

  it('is possible from close in, past the ends of the fan', () => {
    expect(isHitAt({ x: 620, y: 288 + 60 })).toBe(false);
  });
});

describe('a lobber', () => {
  it('lobs a shell at the player every 2.7 s, from the mortar on its back', () => {
    const player = { x: 140, y: 400 };
    const { hazards, shots, path } = follow(enemyWith({ kind: 'lobber', x: 800, y: 200 }), 162 * 3, player);
    expect(hazards.map(({ stepIndex }) => stepIndex)).toEqual([161, 323, 485]);
    for (const { hazard } of hazards) {
      expect(hazard).toEqual(lobShell({ x: 788, y: 174 }, player, LOBBER.burst));
    }
    expect(shots).toEqual([]);
    // It stays where the formation puts it.
    expect(path.every(({ x, y }) => x === 800 && y === 200)).toBe(true);
  });

  it('leaves the ordinary fire of its row to the ship behind', () => {
    const updates = advance(sceneOf([['lobber', 'drone', 'gap', 'gap']]), 160);
    const fired = updates.flatMap(({ bullets, enemies }) =>
      bullets.map(({ x }) => ({ x, droneX: enemies[1]?.x ?? NaN })),
    );
    expect(fired.length).toBeGreaterThan(0);
    for (const { x, droneX } of fired) expect(x).toBeCloseTo(droneX);
  });
});

describe('beating a lobber', () => {
  /** Plays one shell from the moment it is lobbed at the ship. Returns whether it cost a life. */
  function isHitWith(input: Input, moveSteps: number): boolean {
    const run = createRun(1);
    const start: Run = {
      ...run,
      projectiles: [lobShell({ x: 788, y: 262 }, run.player, LOBBER.burst)],
      phase: { kind: 'intermission', secondsLeft: 9, next: { kind: 'boss' } },
    };
    const moved = playSteps(start, input, moveSteps);
    const events = [...moved.events, ...playSteps(runOf(moved.state), inputWith(), 240).events];
    return events.some(({ kind }) => kind === 'playerLost');
  }

  it('takes a move forward under the arc, because the shell hits a ship that keeps still', () => {
    expect(isHitWith(inputWith(), 1)).toBe(true);
    expect(isHitWith(inputWith({ moveX: 1 }), 60)).toBe(false);
  });
});

/** A wave with nothing but one ship, which goes its own way. */
function waveWith(enemy: Enemy, projectiles: readonly Projectile[] = []): Run {
  const { formation } = sceneOf([]);
  return {
    ...createRun(1),
    enemies: [enemy],
    projectiles,
    phase: { kind: 'wave', waveIndex: 0, formation, waiting: [] },
  };
}

describe('a pinwheel', () => {
  const REST_STEPS = 66;
  const SPIN_STEPS = 204;

  function pinwheelWith(changes: Partial<Enemy> = {}): Enemy {
    return enemyWith({
      kind: 'pinwheel',
      x: 720,
      y: 200,
      course: {
        kind: 'holding',
        holdPoint: { x: 720, y: 200 },
        stayedSeconds: 0,
        extra: { kind: 'spiral', angleRadians: 0 },
      },
      ...changes,
    });
  }

  it('drifts in at 150 px/s with its blades still, and starts once it is in place', () => {
    const { path, shots } = follow(pinwheelWith({ x: 1020 }), 125);
    expect(path[59]?.x).toBeCloseTo(870);
    const start = path.findIndex(({ act }) => act.step === 'attacking');
    // 300 px at 150 px/s.
    expect(start).toBe(119);
    expect(path[start]).toMatchObject({ x: 720, y: 200 });
    expect(shots).toEqual([]);
  });

  it('rests for 1.1 s, spins for 3.4 s and goes to rest at another height', () => {
    const { path, seed } = follow(pinwheelWith(), REST_STEPS + SPIN_STEPS + 400);
    const steps = path.map(({ act }) => act.step);
    expect(steps.indexOf('attacking')).toBe(REST_STEPS - 1);
    const rest = steps.indexOf('waiting', REST_STEPS);
    expect(rest).toBe(REST_STEPS + SPIN_STEPS - 1);
    const again = steps.indexOf('attacking', rest);
    expect(again - rest).toBeGreaterThanOrEqual(REST_STEPS);
    const height = path[again]?.y ?? NaN;
    expect(height).not.toBe(200);
    expect(height).toBeGreaterThanOrEqual(68);
    expect(height).toBeLessThanOrEqual(476);
    expect(seed).not.toBe(1);
  });

  it('fires two opposite bullets every 0.17 s, each pair at a larger angle, wherever the player is', () => {
    const { shots } = follow(pinwheelWith(), REST_STEPS + SPIN_STEPS);
    expect(follow(pinwheelWith(), REST_STEPS + SPIN_STEPS, { x: 900, y: 80 }).shots).toEqual(shots);
    expect(shots).toHaveLength(2 * 19);
    for (let i = 0; i < shots.length; i += 2) {
      const [one, other] = [shots[i], shots[i + 1]];
      if (one === undefined || other === undefined) throw new Error('Expected a pair');
      expect(other.stepIndex).toBe(one.stepIndex);
      const spinningSeconds = (one.stepIndex - (REST_STEPS - 1)) / 60;
      expect(Math.abs(spinningSeconds - (i / 2 + 1) * 0.17)).toBeLessThan(1 / 60);
      const angle = 2.1 * spinningSeconds;
      for (const [{ bullet }, direction] of [[one, 1], [other, -1]] as const) {
        expect(bullet.velocityXPxPerSecond).toBeCloseTo(130 * Math.cos(angle) * direction);
        expect(bullet.velocityYPxPerSecond).toBeCloseTo(130 * Math.sin(angle) * direction);
        expect(bullet.x).toBeCloseTo(720 + 20 * Math.cos(angle) * direction);
        expect(bullet.y).toBeCloseTo(200 + 20 * Math.sin(angle) * direction);
      }
    }
  });

  it('leaves to the right after 24 s, whatever it is doing', () => {
    const { path, shots } = follow(pinwheelWith(), 24 * 60 + 200);
    const leaving = path.findIndex(({ course }) => course.kind === 'leaving');
    expect(leaving).toBe(24 * 60 - 1);
    expect(path[leaving]?.act.step).toBe('waiting');
    expect((path[leaving + 1]?.x ?? NaN) - (path[leaving]?.x ?? NaN)).toBeCloseTo(200 / 60);
    expect(path.length).toBeLessThan(leaving + 80);
    expect(path.at(-1)?.x).toBeGreaterThan(970);
    expect(shots.every(({ stepIndex }) => stepIndex < leaving)).toBe(true);
  });

  it('is beaten by circling with the spiral, where keeping still is not safe', () => {
    const radiusPx = 110;
    /** Whether a ship at this angle around the pinwheel is hit during one spin. */
    const isHitAt = (angleAt: (spinningSeconds: number) => number): boolean => {
      let enemies: readonly Enemy[] = [
        pinwheelWith({ act: { step: 'attacking', seconds: 0 } }),
      ];
      let projectiles: readonly Projectile[] = [];
      for (let i = 1; i < SPIN_STEPS; i++) {
        const angle = angleAt(i / 60);
        const x = 720 + Math.cos(angle) * radiusPx;
        const y = 200 + Math.sin(angle) * radiusPx;
        const update = updateByKind(enemies, enemySceneWith({ player: { x, y } }));
        ({ enemies } = update);
        projectiles = [...moveProjectiles(projectiles, []), ...update.bullets];
        if (isPlayerHit({ ...createPlayer(), x, y }, enemies, projectiles)) return true;
      }
      return false;
    };
    // Halfway between the two arms, as they are when their bullets get this far.
    const delaySeconds = (radiusPx - 20) / 130;
    const between = (seconds: number): number => 2.1 * (seconds - delaySeconds) + Math.PI / 2;
    expect(isHitAt(between)).toBe(false);
    expect(isHitAt(() => between(0))).toBe(true);
  });

  it('is destroyed by four hits while it rests', () => {
    const volley = [0, 1, 2, 3].map((i) => shotWith({ volleyId: i, x: 600 - i * 24, y: 200 }));
    const { state } = playSteps(waveWith(pinwheelWith(), volley), inputWith(), 30);
    expect(runOf(state)).toMatchObject({ enemies: [], projectiles: [], score: 350 });
  });
});

describe('a layer', () => {
  const layer = enemyWith({
    kind: 'layer',
    x: 1020,
    y: 200,
    course: { kind: 'crossing', centreYPx: 200 },
  });
  const crossing = follow(layer, 1200);

  it('crosses at 95 px/s in a wave of 85 px, and leaves on the left', () => {
    expect(crossing.path[59]?.x).toBeCloseTo(925);
    expect(crossing.path.at(-1)?.x).toBeGreaterThanOrEqual(-25);
    expect(crossing.path.length).toBeLessThan(700);
    const heights = crossing.path.map(({ y }) => y);
    expect(Math.min(...heights)).toBeCloseTo(115, 0);
    expect(Math.max(...heights)).toBeCloseTo(285, 0);
    expect(crossing.shots).toEqual([]);
  });

  it('leaves a mine behind it after 1.2 s and then every second, until x = 120', () => {
    const { hazards: mines, path } = crossing;
    expect(mines.map(({ stepIndex }) => stepIndex)).toEqual(mines.map((_, i) => 71 + i * 60));
    for (const { stepIndex, hazard: mine } of mines) {
      const { x = NaN, y = NaN } = path[stepIndex] ?? {};
      expect(mine).toEqual({ kind: 'mine', x: x + 34, y, ageSeconds: 0, armedSeconds: undefined });
      expect(x).toBeGreaterThan(120);
    }
    // From 906 px on, one for every 95 px.
    expect(mines).toHaveLength(9);
  });

  it('is beaten early by two hits, and then lays no more mines', () => {
    const minesIn = (run: Run): number =>
      run.projectiles.filter(({ kind }) => kind === 'mine').length;
    const start = { ...layer, x: 900, act: { step: 'attacking', seconds: 0.9 } } as const;
    const left = runOf(playSteps(waveWith(start), inputWith(), 90).state);
    expect(minesIn(left)).toBe(2);

    const y = 200 + Math.sin(900 / 85) * 85;
    const shots = [0, 1].map((i) => shotWith({ volleyId: i, x: 850 - i * 24, y }));
    const beaten = runOf(playSteps(waveWith(start, shots), inputWith(), 90).state);
    expect(minesIn(beaten)).toBe(0);
    expect(beaten.score).toBe(250);
  });
});

describe('a sniper', () => {
  const AIM_STEPS = 120;
  const LOCKED_STEPS = 30;
  /** 0.22 s is not a whole number of steps. */
  const BEAM_STEPS = 14;
  const REST_STEPS = 29;

  function sniperWith(changes: Partial<Enemy> = {}, angleRadians = Math.PI): Enemy {
    const { x = 850, y = 200 } = changes;
    return enemyWith({
      kind: 'sniper',
      x,
      y,
      course: {
        kind: 'holding',
        holdPoint: { x: 850, y },
        stayedSeconds: 0,
        extra: { kind: 'aim', angleRadians, direction: 1 },
      },
      ...changes,
    });
  }

  function angleOf(sniper: Enemy | undefined): number {
    const line = sniper && lineOfFire(sniper);
    if (line === undefined) throw new Error('Expected a sniper that holds its place');
    return line.angleRadians;
  }

  it('aims for 2 s, locks for 0.5 s, fires for 0.22 s and rests, and announces the lock and the beam', () => {
    const cycleSteps = AIM_STEPS + LOCKED_STEPS + BEAM_STEPS + REST_STEPS;
    const { path, events, shots } = follow(sniperWith(), cycleSteps + 1);
    const steps = path.map(({ act }) => act.step);
    expect(steps.indexOf('warning')).toBe(AIM_STEPS - 1);
    expect(steps.indexOf('attacking')).toBe(AIM_STEPS + LOCKED_STEPS - 1);
    expect(steps.indexOf('resting')).toBe(AIM_STEPS + LOCKED_STEPS + BEAM_STEPS - 1);
    expect(steps.lastIndexOf('resting')).toBe(cycleSteps - 2);
    expect(shots).toEqual([]);

    const [locked, fired] = events;
    const { x = NaN, y = NaN } = path[AIM_STEPS - 1] ?? {};
    expect(events).toHaveLength(2);
    expect(locked).toEqual({ stepIndex: AIM_STEPS - 1, event: { kind: 'enemyWarning', x, y } });
    const angle = angleOf(path[AIM_STEPS - 1]);
    expect(fired).toEqual({
      stepIndex: AIM_STEPS + LOCKED_STEPS - 1,
      event: { kind: 'enemyBeamFired', x: x + Math.cos(angle) * 44, y: y + Math.sin(angle) * 44 },
    });
  });

  it('comes in fast, and drifts at 30 px/s between the heights of a formation while it aims', () => {
    const { path } = follow(sniperWith({ x: 1020 }), 60);
    // A little of its speed goes into the drift.
    expect(Math.abs((path[29]?.x ?? NaN) - 870)).toBeLessThan(1);
    expect(path.at(-1)).toMatchObject({ x: 850, y: expect.closeTo(230) as number });

    const low = follow(sniperWith({ y: 470 }), 24 * 60 - 1).path.map(({ y }) => y);
    expect(Math.max(...low)).toBe(476);
    expect(low.at(-1)).toBeLessThan(470);
  });

  it('turns its aim towards the player at no more than 1.1 rad/s, the short way round', () => {
    const player = { x: 400, y: 510 };
    const { path } = follow(sniperWith(), AIM_STEPS, player);
    path.slice(1).forEach((sniper, i) => {
      const turned = Math.abs(angleOf(sniper) - angleOf(path[i]));
      expect(turned).toBeLessThanOrEqual(1.1 / 60 + 1e-9);
    });
    const { x = NaN, y = NaN } = path.at(-2) ?? {};
    const wanted = Math.atan2(player.y - y, player.x - x);
    // It ends on the player, seen from where it was just before.
    expect(angleOf(path.at(-1))).toBeCloseTo(wanted, 2);
    // Straight up from the left takes less than a quarter turn, and not most of a circle.
    const across = follow(sniperWith({}, -Math.PI + 0.1), 30, { x: 140, y: 240 }).path;
    expect(Math.abs(angleOf(across.at(-1)) - -Math.PI)).toBeLessThan(0.2);
  });

  it('holds still from the lock to the end of its rest, wherever the player goes', () => {
    const { path } = follow(sniperWith(), AIM_STEPS);
    const [locked] = path.slice(-1);
    if (locked === undefined) throw new Error('Expected a sniper');
    const held = follow(locked, LOCKED_STEPS + BEAM_STEPS + REST_STEPS, { x: 140, y: 60 }).path;
    for (const { x, y, course } of held) {
      expect({ x, y }).toEqual({ x: locked.x, y: locked.y });
      expect(course).toMatchObject({ extra: { angleRadians: angleOf(locked) } });
    }
  });

  it('hurts a ship within 12 px of its beam, in front of it, and only while it fires', () => {
    const at = (x: number, y: number): Player => ({ ...createPlayer(), x, y });
    const firing = sniperWith({ act: { step: 'attacking', seconds: 0.1 } });
    expect(isPlayerHit(at(140, 211), [firing], [])).toBe(true);
    expect(isPlayerHit(at(140, 213), [firing], [])).toBe(false);
    expect(isPlayerHit(at(920, 200), [firing], [])).toBe(false);
    expect(isPlayerHit({ ...at(140, 200), shieldSeconds: 1 }, [firing], [])).toBe(false);
    for (const step of ['waiting', 'warning', 'resting'] as const) {
      expect(isPlayerHit(at(140, 200), [sniperWith({ act: { step, seconds: 0 } })], [])).toBe(false);
    }

    // The same distance, for a beam at 45 degrees.
    const slanted = sniperWith({ act: { step: 'attacking', seconds: 0.1 } }, (Math.PI * 3) / 4);
    expect(isPlayerHit(at(650, 400 + 11 * Math.SQRT2), [slanted], [])).toBe(true);
    expect(isPlayerHit(at(650, 400 + 13 * Math.SQRT2), [slanted], [])).toBe(false);
  });

  it('leaves to the right after 24 s, and stops its beam', () => {
    const start = sniperWith({ act: { step: 'attacking', seconds: 0 } });
    const { course } = start;
    if (course.kind !== 'holding') throw new Error('Expected it to hold a place');
    const old = { ...start, course: { ...course, stayedSeconds: 24 - 1 / 60 } };
    const { path } = follow(old, 1);
    expect(path).toMatchObject([{ course: { kind: 'leaving' }, act: { step: 'waiting' } }]);
  });

  describe('is beaten', () => {
    /** Keeps still until the aim is locked, and then moves on for as long as the beam needs. */
    function isHitAfter(input: Input): boolean {
      const start = waveWith(sniperWith());
      const locked = playSteps(start, inputWith(), AIM_STEPS);
      expect(locked.events.map(({ kind }) => kind)).toEqual(['enemyWarning']);
      const { events } = playSteps(runOf(locked.state), input, LOCKED_STEPS + BEAM_STEPS);
      expect(events.map(({ kind }) => kind)).toContain('enemyBeamFired');
      return events.some(({ kind }) => kind === 'playerLost');
    }

    it('by leaving the line once it is locked', () => {
      expect(isHitAfter(inputWith())).toBe(true);
      expect(isHitAfter(inputWith({ moveY: 1 }))).toBe(false);
      expect(isHitAfter(inputWith({ moveY: -1 }))).toBe(false);
    });

    it('by two hits', () => {
      const shots = [0, 1].map((i) => shotWith({ volleyId: i, x: 780 - i * 24, y: 200 }));
      const { state } = playSteps(waveWith(sniperWith(), shots), inputWith(), 15);
      expect(runOf(state)).toMatchObject({ enemies: [], score: 300 });
    });
  });
});
