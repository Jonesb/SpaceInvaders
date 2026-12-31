import { describe, expect, it } from 'vitest';
import { createBoss, updateBoss } from './boss';
import { BOSSES, CARRIER, FIELD } from './config';
import { levelAt } from './levels';
import type { Boss, Bullet } from './types';

const { bossAttack } = levelAt(0);
const PLAYER_POSITION = { x: 140, y: 420 };
const [hull] = CARRIER.hull;
const arrived: Boss = { ...createBoss('carrier'), x: BOSSES.carrier.holdXPx };

function advance(start: Boss, steps: number): { boss: Boss; ys: number[]; volleys: (readonly Bullet[])[] } {
  let boss = start;
  const ys: number[] = [];
  const volleys: (readonly Bullet[])[] = [];
  for (let i = 0; i < steps; i++) {
    const { boss: moved, bullets = [] } = updateBoss(boss, PLAYER_POSITION, bossAttack);
    boss = moved;
    ys.push(boss.y);
    if (bullets.length > 0) volleys.push(bullets);
  }
  return { boss, ys, volleys };
}

describe('movement', () => {
  it('enters from the right without firing, then stops', () => {
    expect(createBoss('carrier').x - hull.widthPx / 2).toBeGreaterThan(FIELD.widthPx);
    const { boss, volleys } = advance(createBoss('carrier'), 142);
    expect(boss.x).toBe(BOSSES.carrier.holdXPx);
    expect(volleys).toEqual([]);
  });

  it('drifts up and down inside the play area', () => {
    const { ys } = advance(arrived, 1200);
    expect(Math.min(...ys)).toBe(FIELD.playTopPx + hull.heightPx / 2);
    expect(Math.max(...ys)).toBe(FIELD.playBottomPx - hull.heightPx / 2);
  });
});

describe('fire', () => {
  it('is a five-bullet fan every 1.6 s at first', () => {
    const { volleys } = advance(arrived, 96 * 3);
    expect(volleys.map((volley) => volley.length)).toEqual([5, 5, 5]);
    expect(volleys[0]?.every((bullet) => bullet.velocityXPxPerSecond < 0)).toBe(true);
  });

  it('comes every 1.1 s with an extra aimed shot from half health', () => {
    const angry: Boss = { ...arrived, health: BOSSES.carrier.health / 2, fireCooldownSeconds: 1.1 };
    const { volleys } = advance(angry, 66 * 3);
    expect(volleys.map((volley) => volley.length)).toEqual([6, 6, 6]);
    const aimed = volleys[0]?.at(-1);
    if (aimed === undefined) throw new Error('Expected an aimed shot');
    expect(aimed.velocityYPxPerSecond / aimed.velocityXPxPerSecond).toBeCloseTo(
      (PLAYER_POSITION.y - aimed.y) / (PLAYER_POSITION.x - aimed.x),
    );
  });
});
