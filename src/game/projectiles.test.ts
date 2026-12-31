import { describe, expect, it } from 'vitest';
import { isPlayerShot, moveProjectiles } from './projectiles';
import { beamAt, bulletAt, shotWith } from './testHelpers';
import type { Point, Projectile, Shot } from './types';

function flight(shot: Shot, targets: readonly Point[], steps: number): Shot[] {
  const path: Shot[] = [];
  let projectiles: Projectile[] = [shot];
  for (let i = 0; i < steps; i++) {
    projectiles = moveProjectiles(projectiles, targets);
    for (const projectile of projectiles) if (projectile.kind === 'shot') path.push(projectile);
  }
  return path;
}

const headingDegrees = (shot: Shot | undefined): number =>
  shot === undefined
    ? NaN
    : (Math.atan2(shot.velocityYPxPerSecond, shot.velocityXPxPerSecond) * 180) / Math.PI;

describe('seeker', () => {
  const seeker = shotWith({ weapon: 'seeker', x: 200, y: 288 });

  it('turns towards a target at no more than 220 degrees/s, at a steady speed', () => {
    const path = flight(seeker, [{ x: 300, y: 500 }], 6);
    expect(headingDegrees(path[0])).toBeCloseTo(220 / 60);
    expect(headingDegrees(path[5])).toBeCloseTo(22);
    const last = path[5];
    expect(Math.hypot(last?.velocityXPxPerSecond ?? 0, last?.velocityYPxPerSecond ?? 0)).toBeCloseTo(480);
  });

  it('does not turn past a target that is nearly straight ahead', () => {
    const [first] = flight(seeker, [{ x: 700, y: 290 }], 1);
    expect(headingDegrees(first)).toBeCloseTo((Math.atan2(2, 500) * 180) / Math.PI);
  });

  it('chooses the nearest target to its right', () => {
    const targets = [{ x: 600, y: 500 }, { x: 400, y: 100 }, { x: 190, y: 500 }];
    expect(headingDegrees(flight(seeker, targets, 1)[0])).toBeLessThan(0);
  });

  it('flies straight without a target ahead', () => {
    const path = flight(seeker, [{ x: 100, y: 500 }], 30);
    expect(path.at(-1)).toMatchObject({ y: 288 });
    expect(path.at(-1)?.x).toBeCloseTo(440);
  });
});

describe('other shots', () => {
  it('never turn', () => {
    const path = flight(shotWith({ x: 200, y: 288 }), [{ x: 300, y: 400 }], 10);
    expect(path.at(-1)).toMatchObject({ y: 288 });
  });
});

describe('range', () => {
  it('stops an arc after 200 px', () => {
    const path = flight(shotWith({ weapon: 'arc', x: 200 }), [], 60);
    const reachPx = (path.at(-1)?.x ?? 0) - 200;
    expect(reachPx).toBeGreaterThan(180);
    expect(reachPx).toBeLessThanOrEqual(200);
  });

  it.each(['pulse', 'trident', 'rail', 'seeker', 'burst'] as const)(
    'lets a %s shot cross the whole field',
    (weapon) => {
      const path = flight(shotWith({ weapon, x: 134 }), [], 200);
      expect(path.at(-1)?.x).toBeGreaterThan(920);
    },
  );
});

describe('the field', () => {
  it('drops bullets that leave it', () => {
    const leaving = { ...bulletAt(-4, 288), velocityXPxPerSecond: -220 };
    expect(moveProjectiles([leaving], [])).toEqual([]);
  });
});

it('a shot and a beam know where their nose was a step ago', () => {
  const [shot, beam] = moveProjectiles([shotWith({ weapon: 'rail', x: 200, y: 288 }), beamAt(200, 288)], []);
  expect(shot).toMatchObject({ x: 240, cameFrom: { x: 260, y: 288 } });
  expect(beam).toMatchObject({ x: 218, cameFrom: { x: 270, y: 288 } });
});

it('only shots and beams belong to the player', () => {
  const beam: Projectile = beamAt(0, 0);
  expect([shotWith(), beam, bulletAt(0, 0)].map(isPlayerShot)).toEqual([true, true, false]);
});
