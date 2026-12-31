import { describe, expect, it } from 'vitest';
import { createBoss, hitBoss } from './boss';
import { catchWebs, hitEnemies, isPlayerHit } from './collisions';
import { LOBBER } from './config';
import { layMine, lobShell, spitWeb, updateHazards } from './hazards';
import { createPlayer } from './player';
import { moveProjectiles } from './projectiles';
import { createRun } from './step';
import { arrived, bulletAt, enemyWith, inputWith, playSteps, runOf, shotWith } from './testHelpers';
import type { Beam, Mine, Point, Projectile, Run, Shell, Web } from './types';

const FAR = { x: 140, y: 288 };
const BLINK_STEPS = 42;

function mineWith(changes: Partial<Mine> = {}): Mine {
  return { ...layMine({ x: 700, y: 288 }), ...changes };
}

/** Runs the timers until the step in which something other than one mine is left. */
function stepsUntilBurst(mine: Mine, player = FAR): { steps: number; left: readonly Projectile[] } {
  let projectiles: readonly Projectile[] = [mine];
  for (let steps = 1; steps < 1000; steps++) {
    ({ projectiles } = updateHazards(projectiles, player));
    if (projectiles.length !== 1) return { steps, left: projectiles };
  }
  throw new Error('The mine never burst');
}

/** A run in a break, so that nothing but the mine happens. */
function runWith(projectiles: readonly Projectile[], changes: Partial<Run> = {}): Run {
  return {
    ...createRun(1),
    projectiles,
    phase: { kind: 'intermission', secondsLeft: 60, next: { kind: 'boss' } },
    ...changes,
  };
}

describe('a mine', () => {
  it('starts to blink when the player is closer than 190 px, and says so once', () => {
    const near = updateHazards([mineWith()], { x: 511, y: 288 });
    expect(near.projectiles).toMatchObject([{ kind: 'mine', armedSeconds: 0 }]);
    expect(near.events).toEqual([{ kind: 'enemyWarning', x: 700, y: 288 }]);
    expect(updateHazards(near.projectiles, { x: 511, y: 288 }).events).toEqual([]);

    const far = updateHazards([mineWith()], { x: 510, y: 288 });
    expect(far.projectiles).toMatchObject([{ kind: 'mine', armedSeconds: undefined }]);
    expect(far.events).toEqual([]);
  });

  it('bursts 0.7 s after it starts to blink, even if the player has left', () => {
    const { projectiles } = updateHazards([mineWith()], { x: 600, y: 288 });
    const [armed] = projectiles;
    if (armed?.kind !== 'mine') throw new Error('Expected a mine');
    expect(stepsUntilBurst(armed).steps).toBe(BLINK_STEPS);
  });

  it('starts to blink by itself after 4.5 s', () => {
    expect(stepsUntilBurst(mineWith()).steps).toBe(270 + BLINK_STEPS);
  });

  it('bursts into six bullets in every direction, at 150 px/s', () => {
    const { left } = stepsUntilBurst(mineWith());
    expect(left).toHaveLength(6);
    left.forEach((bullet, i) => {
      if (bullet.kind !== 'bullet') throw new Error(`Expected a bullet, but got a ${bullet.kind}`);
      const { x, y, velocityXPxPerSecond, velocityYPxPerSecond } = bullet;
      expect({ x, y }).toEqual({ x: 700, y: 288 });
      expect(Math.hypot(velocityXPxPerSecond, velocityYPxPerSecond)).toBeCloseTo(150);
      const angle = 0.3 + (i * Math.PI) / 3;
      expect(velocityXPxPerSecond).toBeCloseTo(150 * Math.cos(angle));
      expect(velocityYPxPerSecond).toBeCloseTo(150 * Math.sin(angle));
    });
  });

  it('drifts left at 14 px/s, and announces its burst where it is then', () => {
    const { state, events } = playSteps(runWith([mineWith()]), inputWith(), 270 + BLINK_STEPS);
    const burst = events.find(({ kind }) => kind === 'ringBurst');
    expect(burst).toMatchObject({ y: 288 });
    expect(burst?.kind === 'ringBurst' ? burst.x : NaN).toBeCloseTo(700 - (14 * 312) / 60);
    expect(runOf(state).projectiles).toHaveLength(6);
  });

  it('costs a life to touch, and is cleared along with that life', () => {
    const player = createPlayer();
    expect(isPlayerHit(player, [], [mineWith({ x: player.x + 24, y: player.y })])).toBe(true);
    expect(isPlayerHit(player, [], [mineWith({ x: player.x + 26, y: player.y })])).toBe(false);

    const run = runWith([mineWith({ x: player.x, y: player.y }), mineWith()]);
    const after = runOf(playSteps(run, inputWith(), 1).state);
    expect(after).toMatchObject({ lives: 2, projectiles: [] });
  });
});

describe('a shell', () => {
  const FLIGHT_STEPS = 81;

  /** Follows a shell that is lobbed from here at the ship, until just before it bursts. */
  function lob(from: Point, target: Point): { path: Shell[]; burst: readonly Projectile[] } {
    let projectiles: readonly Projectile[] = [lobShell(from, target, LOBBER.burst)];
    const path: Shell[] = [];
    for (;;) {
      ({ projectiles } = updateHazards(moveProjectiles(projectiles, []), target));
      const [shell] = projectiles;
      if (shell?.kind !== 'shell') return { path, burst: projectiles };
      path.push(shell);
    }
  }

  it.each([
    [{ x: 800, y: 260 }, FAR],
    [{ x: 700, y: 450 }, { x: 140, y: 64 }],
    [{ x: 850, y: 50 }, { x: 400, y: 512 }],
  ])('from %o bursts after 1.35 s beside the player at %o, at the same height', (from, target) => {
    const { path, burst } = lob(from, target);
    expect(path).toHaveLength(FLIGHT_STEPS - 1);
    expect(burst).toHaveLength(8);
    for (const { x, y } of burst) {
      expect(x).toBeCloseTo(target.x + 8);
      expect(y).toBeCloseTo(target.y);
    }
  });

  it('rises first, and may leave the top of the play area on its way', () => {
    const { path } = lob({ x: 850, y: 50 }, { x: 140, y: 64 });
    const heights = path.map(({ y }) => y);
    expect(Math.min(...heights)).toBeLessThan(0);
    expect(heights.at(-1)).toBeGreaterThan(50);
  });

  it('bursts into eight bullets in every direction, at 140 px/s, and announces it', () => {
    const shell: Shell = { ...lobShell({ x: 300, y: 200 }, FAR, LOBBER.burst), fuseSeconds: 1 / 60 };
    const { projectiles, events } = updateHazards([shell], FAR);
    expect(events).toEqual([{ kind: 'ringBurst', x: 300, y: 200 }]);
    projectiles.forEach((bullet, i) => {
      if (bullet.kind !== 'bullet') throw new Error(`Expected a bullet, but got a ${bullet.kind}`);
      const angle = 0.2 + (i * Math.PI) / 4;
      expect(bullet.velocityXPxPerSecond).toBeCloseTo(140 * Math.cos(angle));
      expect(bullet.velocityYPxPerSecond).toBeCloseTo(140 * Math.sin(angle));
    });
  });

  it('bursts into the ring that it was lobbed with', () => {
    const ring = { bulletCount: 3, firstAngleRadians: 0, bulletSpeedPxPerSecond: 90 };
    const shell: Shell = { ...lobShell({ x: 300, y: 200 }, FAR, ring), fuseSeconds: 1 / 60 };
    const { projectiles } = updateHazards([shell], FAR);
    expect(projectiles).toHaveLength(3);
    expect(projectiles[0]).toMatchObject({ velocityXPxPerSecond: 90, velocityYPxPerSecond: 0 });
  });

  it('costs a life to touch, is cleared with that life, and lets shots through', () => {
    const player = createPlayer();
    const touching = { ...lobShell({ x: 800, y: 100 }, player, LOBBER.burst), x: player.x, y: player.y };
    expect(isPlayerHit(player, [], [touching])).toBe(true);
    const above = { ...touching, y: 200 };
    const after = runOf(playSteps(runWith([touching, above]), inputWith(), 1).state);
    expect(after).toMatchObject({ lives: 2, projectiles: [] });

    const shot = shotWith({ x: 700, y: 200 });
    expect(hitEnemies([], [shot, { ...above, x: 700 }]).projectiles).toHaveLength(2);
  });
});

describe('a web', () => {
  const HELD_STEPS = 120;

  function webAt(x: number, y: number): Web {
    return { ...spitWeb({ x: 800, y: 288 }, FAR), x, y };
  }

  it('halves the speed of the ship that it catches for 2 s, for no life', () => {
    const start = runWith([]);
    const { x, y } = start.player;
    const caught = playSteps({ ...start, projectiles: [webAt(x, y)] }, inputWith(), 1);
    expect(caught.events).toEqual([{ kind: 'webCaught', x, y }]);
    const held = runOf(caught.state);
    expect(held).toMatchObject({ lives: 3, projectiles: [], player: { slowSeconds: 2 } });

    const forward = inputWith({ moveX: 1 });
    const slow = runOf(playSteps(held, forward, HELD_STEPS).state);
    expect(slow.player.x - x).toBeCloseTo(320);
    expect(slow.player.slowSeconds).toBe(0);
    const free = runOf(playSteps(slow, forward, 30).state);
    expect(free.player.x - slow.player.x).toBeCloseTo(160);
  });

  it('has a hit area of 32 x 36 px, and moves at 170 px/s', () => {
    const player = createPlayer();
    const isCaughtAt = (dx: number, dy: number): boolean =>
      catchWebs(player, [webAt(player.x + dx, player.y + dy)]).events.length > 0;
    expect([isCaughtAt(29, 0), isCaughtAt(31, 0), isCaughtAt(0, 23), isCaughtAt(0, 25)]).toEqual([
      true,
      false,
      true,
      false,
    ]);
    const [moved] = moveProjectiles([webAt(700, 288)], []);
    expect(moved?.x).toBeCloseTo(700 - 170 / 60);
  });

  it('costs no life by itself', () => {
    const player = createPlayer();
    expect(isPlayerHit(player, [], [webAt(player.x, player.y)])).toBe(false);
  });

  it('flies on through a ship that can not be hurt', () => {
    const player = createPlayer();
    const web = webAt(player.x, player.y);
    for (const safe of [{ shieldSeconds: 1 }, { invulnerableSeconds: 1 }]) {
      const result = catchWebs({ ...player, ...safe }, [web]);
      expect(result).toEqual({ player: { ...player, ...safe }, projectiles: [web], events: [] });
    }
  });

  it('lets go of a ship that is lost, and is cleared with its life', () => {
    const start = runWith([bulletAt(140, 288), webAt(600, 100)]);
    const slowed = { ...start, player: { ...start.player, slowSeconds: 1 } };
    const after = runOf(playSteps(slowed, inputWith(), 1).state);
    expect(after).toMatchObject({ lives: 2, projectiles: [], player: { slowSeconds: 0 } });
  });

  it('is destroyed by one shot, for no points, which counts as a hit', () => {
    const result = hitEnemies([], [shotWith({ x: 700, volleyId: 5 }), webAt(710, 288)]);
    expect(result).toMatchObject({ projectiles: [], points: 0, hitVolleyIds: [5] });
    expect(result.events).toEqual([{ kind: 'explosion', x: 710, y: 288, sizePx: 22 }]);
  });
});

describe('shooting a mine', () => {
  it('destroys it without a burst, for no points, and counts as a hit', () => {
    const armed = mineWith({ x: 330, armedSeconds: 0 });
    const run = runWith([armed], {
      enemies: [enemyWith({ x: 900, y: 100 })],
      phase: {
        kind: 'wave',
        waveIndex: 0,
        formation: {
          motion: { kind: 'marching', direction: 1 },
          startingCount: 1,
          fireCooldownSeconds: 60,
          diveCooldownSeconds: 60,
        },
        waiting: [],
      },
    });
    const fired = playSteps(run, inputWith({ fire: true }), 1);
    const { state, events } = playSteps(runOf(fired.state), inputWith(), 90);
    expect(events).toMatchObject([{ kind: 'explosion', sizePx: 22 }]);
    expect(runOf(state)).toMatchObject({
      projectiles: [],
      score: 0,
      tally: { hitVolleyCount: 1, missedVolleyCount: 0, destroyedCount: 0 },
    });
  });

  it('stops the shot, which hits whatever is farther to the left', () => {
    const shot = shotWith({ x: 700 });
    const behind = enemyWith({ x: 705 });
    const spared = hitEnemies([behind], [shot, mineWith()]);
    expect(spared).toMatchObject({ enemies: [{ id: 0 }], projectiles: [], hitVolleyIds: [0] });

    const inFront = enemyWith({ x: 695 });
    const shielded = hitEnemies([inFront], [shot, mineWith()]);
    expect(shielded).toMatchObject({ enemies: [], projectiles: [{ kind: 'mine' }] });
  });

  it('with a rail gun or the beam goes on to what is behind', () => {
    const beam: Beam = { kind: 'beam', volleyId: 0, x: 700, y: 288, hitEnemyIds: [] };
    for (const shot of [shotWith({ weapon: 'rail', x: 700 }), beam]) {
      const result = hitEnemies([enemyWith({ x: 720 })], [shot, mineWith()]);
      expect(result.enemies).toEqual([]);
      expect(result.projectiles).toMatchObject([{ kind: shot.kind }]);
    }
  });

  it('with Burst reaches every mine and enemy within its splash, whichever it hits', () => {
    const shell = shotWith({ weapon: 'burst', x: 700 });
    const mines = [mineWith(), mineWith({ y: 350 }), mineWith({ y: 380 })];
    const neighbour = enemyWith({ x: 740, y: 330 });
    const atMine = hitEnemies([neighbour], [shell, ...mines]);
    expect(atMine).toMatchObject({ enemies: [], projectiles: [{ kind: 'mine', y: 380 }] });

    const atEnemy = hitEnemies([enemyWith({ x: 690 })], [shell, ...mines]);
    expect(atEnemy).toMatchObject({ enemies: [], projectiles: [{ kind: 'mine', y: 380 }] });
  });
});

it('a boss does not use up mines', () => {
  const boss = arrived(createBoss('queen'));
  const mine = mineWith({ x: boss.x, y: boss.y });
  expect(hitBoss(boss, [mine]).projectiles).toEqual([mine]);
});
