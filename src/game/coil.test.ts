import { describe, expect, it } from 'vitest';
import { corePlace, createBoss, hitBoss, isPlayerTouchingBoss } from './boss';
import { coilLinks, isInRing } from './coil';
import { BEAM, BOSSES, COIL, WEAPON_ORDER, WEAPONS } from './config';
import { createRun } from './step';
import { arrived, beamAt, followBoss, inputWith, playSteps, runOf, shotWith } from './testHelpers';
import type { Boss, Coil, Projectile, Run, WeaponKind } from './types';

const coil = arrived(createBoss('coil'));
const angry: Coil = { ...coil, health: BOSSES.coil.health / 2 };
const LEFT = Math.PI;
/** With the gap on the player's side, and with it on the other side. */
const facing: Coil = { ...coil, gapRadians: LEFT };
const facingAway: Coil = { ...coil, gapRadians: 0 };

function coilsIn(path: readonly Boss[]): Coil[] {
  return path.flatMap((boss) => (boss.kind === 'coil' ? [boss] : []));
}

/** How far the gap turned in the last step. */
function turnPerSecond(start: Coil): number {
  const [next] = coilsIn(followBoss(start, 1).path);
  const turn = (next?.gapRadians ?? NaN) - start.gapRadians;
  return Math.atan2(Math.sin(turn), Math.cos(turn)) * 60;
}

/** Flies on its own until it has hit or passed the coil, which stands still for it. */
function fly(projectile: Projectile, boss: Coil): { health: number; events: readonly string[] } {
  const still: Run = {
    ...createRun(1),
    projectiles: [projectile],
    phase: { kind: 'intermission', secondsLeft: 60, next: { kind: 'boss' } },
  };
  let run = still;
  while (run.projectiles.length > 0) {
    run = runOf(playSteps(run, inputWith(), 1).state);
    const hits = hitBoss(boss, run.projectiles);
    if (hits.events.length > 0) {
      return { health: hits.boss.health, events: hits.events.map(({ kind }) => kind) };
    }
  }
  return { health: boss.health, events: [] };
}

describe('the ring of a coil', () => {
  /** A place at an angle from the middle of the gap, and at a distance from the middle of the ring. */
  const isBlockedAt = (fromGapRadians: number, fromRingPx = 0): boolean => {
    const radians = facing.gapRadians + fromGapRadians;
    const distancePx = facing.radiusPx + fromRingPx;
    return isInRing(facing, {
      x: facing.x + Math.cos(radians) * distancePx,
      y: facing.y + Math.sin(radians) * distancePx,
    });
  };

  it('is open for 0.42 radians on either side of the gap, and shut everywhere else', () => {
    expect([-0.41, 0, 0.41].map((radians) => isBlockedAt(radians))).toEqual([false, false, false]);
    expect([-0.43, 0.43, 1.5, 3.1, -3.1].map((radians) => isBlockedAt(radians))).toEqual(Array(5).fill(true));
  });

  it('is 40 px wide', () => {
    expect([-19, 19].map((px) => isBlockedAt(LEFT, px))).toEqual([true, true]);
    expect([-21, 21].map((px) => isBlockedAt(LEFT, px))).toEqual([false, false]);
  });

  it('has its 12 links on the ring, all outside the gap', () => {
    const links = coilLinks(facing);
    expect(links).toHaveLength(12);
    expect(links.every((link) => isInRing(facing, link))).toBe(true);
  });
});

describe('a shot at a coil', () => {
  const from = { x: 500, y: coil.y };

  it.each(WEAPON_ORDER)('with %s reaches the core through the gap, and is stopped by the ring', (weapon) => {
    // The arc reaches only 200 px.
    const shot = shotWith({ weapon, ...from, x: weapon === 'arc' ? 630 : from.x });
    expect(fly(shot, facing)).toEqual({ health: 200 - WEAPONS[weapon].damage, events: ['coreHit'] });
    expect(fly(shot, facingAway)).toEqual({ health: 200, events: ['shotBlocked'] });
  });

  it('with the beam does the same', () => {
    const beam = beamAt(from.x, from.y);
    expect(fly(beam, facing)).toEqual({ health: 200 - BEAM.damage, events: ['coreHit'] });
    expect(fly(beam, facingAway)).toEqual({ health: 200, events: ['shotBlocked'] });
  });

  it('is stopped beside the gap, on both sides', () => {
    expect(fly(shotWith(from), { ...facing, gapRadians: LEFT + 0.4 }).events).toEqual(['coreHit']);
    for (const besideRadians of [-0.5, 0.5]) {
      const turned: Coil = { ...facing, gapRadians: LEFT + besideRadians };
      expect(fly(shotWith(from), turned)).toEqual({ health: 200, events: ['shotBlocked'] });
    }
  });

  it('with the rail gun never skips the ring, wherever its steps fall', () => {
    // It flies 40 px in a step, which is as far as the ring is wide.
    const events = Array.from({ length: 80 }, (_, i) =>
      fly(shotWith({ weapon: 'rail', x: 500 + i / 2, y: coil.y }), facingAway).events,
    );
    expect(events).toEqual(Array(80).fill(['shotBlocked']));
  });

  it('with the rail gun is stopped when its nose was in the ring at any time in its last step, and not before', () => {
    const { size } = WEAPONS.rail;
    const eventsWithNoseAt = (x: number): number => {
      const [noseX, y] = [coil.x + x, coil.y];
      const shot = shotWith({ weapon: 'rail', x: noseX - size.widthPx / 2, y, cameFrom: { x: noseX - 40, y } });
      return hitBoss(facingAway, [shot]).events.length;
    };
    // The ring is between 108 and 68 px from the centre, and a step is 40 px.
    expect([-109, -107, -69, -29, -27].map(eventsWithNoseAt)).toEqual([0, 1, 1, 1, 0]);
  });

  it('is stopped by the far side of the ring when it gets in but misses the core', () => {
    const shot = shotWith({ x: coil.x + 25, y: coil.y - 30 });
    expect(fly(shot, facing)).toEqual({ health: 200, events: ['shotBlocked'] });
  });

  it('flies past above the ring', () => {
    expect(fly(shotWith({ ...from, y: coil.y - 112 }), facingAway)).toEqual({ health: 200, events: [] });
  });

  it('meets the ring where it is now, not where it was at rest', () => {
    const shot = shotWith({ ...from, y: coil.y - 112 });
    expect(fly(shot, { ...facingAway, radiusPx: 112 }).events).toEqual(['shotBlocked']);
  });
});

describe('a shot fired from close to a coil', () => {
  /** What becomes of one shot from a ship that is level with the core, this far to the left of it. */
  function fireFrom(distancePx: number, weapon: WeaponKind | 'beam', boss: Coil): (readonly [string, number])[] {
    const start = createRun(1);
    const run: Run = {
      ...start,
      player: { ...start.player, x: boss.x - distancePx, y: boss.y, chargedSeconds: weapon === 'beam' ? 1 : 0 },
      arsenal: { owned: ['pulse', 'rail'], selected: weapon === 'beam' ? 'pulse' : weapon },
      phase: { kind: 'boss', boss },
    };
    const fired = playSteps(run, inputWith({ fire: weapon !== 'beam' }), 1);
    const flown = playSteps(runOf(fired.state), inputWith(), 30);
    const { phase, lives } = runOf(flown.state);
    // The ship is close, but doesn't touch the ring.
    expect(lives).toBe(3);
    const health = phase.kind === 'boss' ? phase.boss.health : NaN;
    return [...fired.events, ...flown.events].flatMap(({ kind }) =>
      kind === 'coreHit' || kind === 'shotBlocked' ? [[kind, health] as const] : [],
    );
  }

  /** From just outside the ring to where the whole beam starts in front of it. */
  const distancesFrom = (nearestPx: number): number[] => Array.from({ length: 40 }, (_, i) => nearestPx + i * 4);
  const wide: Coil = { ...angry, gapRadians: 0, radiusPx: 113 };

  it.each(['pulse', 'rail', 'beam'] as const)('with the %s never skips the ring', (weapon) => {
    for (const [boss, nearestPx] of [[facingAway, 124], [wide, 150]] as const) {
      const results = distancesFrom(nearestPx).map((distancePx) => fireFrom(distancePx, weapon, boss));
      expect(results).toEqual(Array(40).fill([['shotBlocked', boss.health]]));
    }
  });

  it.each([['pulse', 1], ['rail', 7], ['beam', 8]] as const)('with the %s still gets in through the gap', (weapon, damage) => {
    const results = distancesFrom(124).map((distancePx) => fireFrom(distancePx, weapon, facing));
    expect(results).toEqual(Array(40).fill([['coreHit', 200 - damage]]));
  });
});

describe('the movement of a coil', () => {
  it('sways at 24 px/s between heights that keep it in the play area', () => {
    const ys = followBoss(coil, 2000).path.map(({ y }) => y);
    expect([Math.min(...ys), Math.max(...ys)]).toEqual([176, 400]);
    expect((ys[59] ?? NaN) - coil.y).toBeCloseTo(24);
  });

  it('turns at 0.95 radians a second, and at a third of that while the gap faces left', () => {
    expect(turnPerSecond(facingAway)).toBeCloseTo(0.95);
    for (const besideRadians of [-0.49, 0, 0.49]) {
      expect(turnPerSecond({ ...coil, gapRadians: LEFT + besideRadians })).toBeCloseTo(0.304);
    }
    for (const besideRadians of [-0.51, 0.51]) {
      expect(turnPerSecond({ ...coil, gapRadians: LEFT + besideRadians })).toBeCloseTo(0.95);
    }
  });

  it('turns the other way and faster from half health down', () => {
    expect(turnPerSecond({ ...facingAway, health: 101 })).toBeCloseTo(0.95);
    expect(turnPerSecond({ ...facingAway, health: 100 })).toBeCloseTo(-1.5);
    expect(turnPerSecond({ ...facing, health: 100 })).toBeCloseTo(-0.48);
  });

  it('lets shots in for 2.8 s of every 8.9 s, and for 1.75 s of every 5.6 s once it is angry', () => {
    const stepsOpen = (start: Coil): { cycle: number; open: number } => {
      const isOpen = coilsIn(followBoss(start, 1500).path).map(
        (at) => !isInRing(at, { x: at.x - at.radiusPx, y: at.y }),
      );
      const openings = isOpen.flatMap((open, i) => (open && isOpen[i - 1] === false ? [i] : []));
      const [first = NaN, second = NaN] = openings;
      return { cycle: second - first, open: isOpen.slice(first, second).filter(Boolean).length };
    };
    const calm = stepsOpen(coil);
    expect(calm.cycle / 60).toBeCloseTo(8.85, 1);
    expect(calm.open / 60).toBeCloseTo(2.76, 1);
    const fast = stepsOpen(angry);
    expect(fast.cycle / 60).toBeCloseTo(5.61, 1);
    expect(fast.open / 60).toBeCloseTo(1.75, 1);
  });

  it('keeps its ring at 88 px, and loosens and tightens it from half health down', () => {
    const radii = (start: Coil): number[] => coilsIn(followBoss(start, 900).path).map(({ radiusPx }) => radiusPx);
    expect(new Set(radii(coil))).toEqual(new Set([88]));
    const settled = radii(angry).slice(300);
    // The ring follows a swing of 16 px with a delay, so it gets only most of the way.
    expect(Math.max(...settled)).toBeCloseTo(100 + 13.3, 0);
    expect(Math.min(...settled)).toBeCloseTo(100 - 13.3, 0);
  });
});

describe('the fire of a coil', () => {
  it.each([
    ['calm', coil, 7, [60, 162, 264]],
    ['angry', angry, 9, [60, 144, 228]],
  ] as const)('is a ring of bullets from its links, when it is %s', (_, start, count, expected) => {
    const { volleys, path } = followBoss(start, 270);
    expect(volleys.map(({ stepIndex }) => stepIndex + 1)).toEqual(expected);
    for (const { stepIndex, bullets } of volleys) {
      const at = coilsIn(path)[stepIndex];
      if (at === undefined) throw new Error('Expected a coil');
      expect(bullets).toHaveLength(count);
      for (const { x, y, velocityXPxPerSecond, velocityYPxPerSecond } of bullets) {
        expect(Math.hypot(x - at.x, y - at.y)).toBeCloseTo(at.radiusPx + 14);
        expect(Math.hypot(velocityXPxPerSecond, velocityYPxPerSecond)).toBeCloseTo(150);
        // Straight outwards, and never out of the gap.
        const radians = Math.atan2(velocityYPxPerSecond, velocityXPxPerSecond);
        expect(Math.cos(radians - Math.atan2(y - at.y, x - at.x))).toBeCloseTo(1);
        expect(Math.cos(radians - at.gapRadians)).toBeLessThan(Math.cos(COIL.gapHalfRadians));
      }
    }
  });
});

describe('a player at a coil', () => {
  const isHitAt = (x: number, y: number, boss: Coil): boolean =>
    isPlayerTouchingBoss({ ...createRun(1).player, x: boss.x + x, y: boss.y + y }, boss);

  it('is hurt by the ring, by any edge of the ship', () => {
    expect(isHitAt(-88, 0, facingAway)).toBe(true);
    // The nose of the ship is 14 px in front of its centre.
    expect([-121, -123].map((x) => isHitAt(x, 0, facingAway))).toEqual([true, false]);
    expect([121, 123].map((x) => isHitAt(x, 0, facing))).toEqual([true, false]);
    expect([-113, -115].map((y) => isHitAt(0, y, facingAway))).toEqual([true, false]);
  });

  it('is safe in the gap and between the ring and the core, but not at the core', () => {
    expect(isHitAt(-88, 0, facing)).toBe(false);
    expect(isHitAt(-45, 0, facing)).toBe(false);
    expect(isHitAt(-28, 0, facing)).toBe(true);
    expect(corePlace(facing)).toMatchObject({ x: facing.x, y: facing.y });
  });
});
