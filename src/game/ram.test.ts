import { describe, expect, it } from 'vitest';
import { bossCore, corePlace, createBoss, hitBoss, isPlayerTouchingBoss } from './boss';
import { BOSSES, PLAYER } from './config';
import { chargeBandOf } from './ram';
import { createRun } from './step';
import { arrived, fanAnglesDegrees, followBoss, inputWith, playSteps, shotWith } from './testHelpers';
import type { Boss, Player, Ram } from './types';

const ram = arrived(createBoss('ram'));
const angry: Ram = { ...ram, health: BOSSES.ram.health / 2 };
const player = { x: 140, y: ram.y };
const resting: Ram = { ...ram, act: { step: 'resting', seconds: 1 } };
const warning: Ram = { ...ram, act: { step: 'warning', seconds: 0 } };
const charging: Ram = { ...ram, act: { step: 'charging', seconds: 0 } };

/** Each step that it goes into, and when. */
function stepsOf(path: readonly Boss[]): (readonly [stepIndex: number, step: string])[] {
  const acts = path.flatMap((boss) => (boss.kind === 'ram' ? [boss.act.step] : []));
  return acts.flatMap((act, i) => (i > 0 && act !== acts[i - 1] ? [[i, act] as const] : []));
}

describe('the ram', () => {
  it('lines up for 1.1 s, warns for 1 s, charges, backs away, and rests for 3.4 s', () => {
    // The first time is 0.25 s shorter, because its wing cases don't have to come down.
    const { path, events } = followBoss(ram, 640, player);
    expect(stepsOf(path)).toEqual([
      [50, 'warning'],
      [110, 'charging'],
      [175, 'returning'],
      [298, 'resting'],
      [502, 'lining'],
      [568, 'warning'],
      [628, 'charging'],
    ]);
    expect(events.map(({ stepIndex, event }) => [stepIndex, event.kind])).toEqual([
      [50, 'enemyWarning'],
      [110, 'enemyCharged'],
      [568, 'enemyWarning'],
      [628, 'enemyCharged'],
    ]);
  });

  it('warns for only 0.7 s from half health down', () => {
    expect(stepsOf(followBoss(angry, 100, player).path)).toEqual([[50, 'warning'], [92, 'charging']]);
  });

  it('follows the height of the player at 130 px/s, but stays in the play area', () => {
    const low = followBoss(ram, 30, { x: 140, y: 540 }).path;
    expect((low[29]?.y ?? NaN) - ram.y).toBeCloseTo(65);
    const lining: Ram = { ...ram, act: { step: 'lining', seconds: 0 } };
    const heightNear = (startY: number, playerY: number): number =>
      followBoss({ ...lining, y: startY }, 60, { x: 140, y: playerY }).path.at(-1)?.y ?? NaN;
    expect(heightNear(200, 60)).toBe(144);
    expect(heightNear(400, 540)).toBe(440);
  });

  it('keeps its height from its warning to the end of its rest, wherever the player goes', () => {
    const { path } = followBoss(warning, 450, { x: 140, y: 100 });
    expect(new Set(path.map(({ y }) => y))).toEqual(new Set([ram.y]));
  });

  it('charges at 620 px/s to the left edge, and backs away at 330 px/s', () => {
    const xs = followBoss(charging, 190).path.map(({ x }) => x);
    expect(((xs[10] ?? NaN) - (xs[40] ?? NaN)) * 2).toBeCloseTo(620);
    expect(((xs[120] ?? NaN) - (xs[90] ?? NaN)) * 2).toBeCloseTo(330);
    expect(Math.min(...xs)).toBeCloseTo(143, 0);
    expect(xs.at(-1)).toBe(815);
  });

  it.each([
    ['calm', ram, [42, 90, 138]],
    ['angry', angry, [42, 90, 138, 186]],
  ])('fires fans of three at the player while it rests, when it is %s', (_, start, expected) => {
    const rest: Ram = { ...start, act: { step: 'resting', seconds: 0 } };
    const { volleys } = followBoss(rest, 300, { x: rest.x - 80 - 300, y: rest.y + 300 });
    expect(volleys.map(({ stepIndex }) => stepIndex + 1)).toEqual(expected);
    for (const { bullets } of volleys) {
      // The player is 45 degrees below straight left, which counts as -45.
      expect(fanAnglesDegrees(bullets)).toEqual([-67, -45, -23]);
      for (const bullet of bullets) {
        expect(Math.hypot(bullet.velocityXPxPerSecond, bullet.velocityYPxPerSecond)).toBeCloseTo(200);
      }
    }
  });

  it('shows its core only while it rests, from the moment that its wing cases are half open', () => {
    const { path } = followBoss({ ...ram, act: { step: 'returning', seconds: 0 } }, 300);
    const openSteps = path.flatMap((boss, i) => (bossCore(boss) === undefined ? [] : [i]));
    // It is in place at once. Half of 1/3 s to open is 10 steps, and half of 0.25 s to shut is 7.5.
    expect([openSteps[0], openSteps.at(-1)]).toEqual([11, 204 + 7]);
    expect(openSteps).toHaveLength(201);
    const arriving = followBoss(createBoss('ram'), 200).path;
    expect(arriving.every((boss) => bossCore(boss) === undefined)).toBe(true);
  });

  it('blocks every shot while its wing cases are shut', () => {
    const { x, y } = corePlace(ram);
    for (const shut of [ram, warning, charging]) {
      expect(hitBoss(shut, [shotWith({ x, y })])).toMatchObject({
        boss: { health: 120 },
        projectiles: [],
        events: [{ kind: 'shotBlocked' }],
      });
    }
    expect(hitBoss(resting, [shotWith({ x, y })]).boss.health).toBe(119);
  });

  it('stops shots at its head even while its core shows', () => {
    const shot = shotWith({ x: ram.x - 100, y: ram.y - 14 });
    const { state } = playSteps(
      { ...createRun(1), projectiles: [shot], phase: { kind: 'boss', boss: resting } },
      inputWith(),
      20,
    );
    expect(state).toMatchObject({ run: { projectiles: [], phase: { boss: { health: 120 } } } });
  });
});

describe('the band of a ram', () => {
  it('shows only during the warning, from the left edge to its head, 136 px high', () => {
    expect([ram, charging, resting].map(chargeBandOf)).toEqual([undefined, undefined, undefined]);
    expect(chargeBandOf(warning)).toEqual({
      from: { x: 0, y: ram.y - 68 },
      to: { x: 755, y: ram.y + 68 },
    });
  });

  it('is where the charge costs a life, and just outside it is safe', () => {
    const isHitAt = (offsetYPx: number): boolean => {
      const pilot: Player = { ...createRun(1).player, x: 400, y: ram.y + offsetYPx };
      return followBoss(charging, 65).path.some((boss) => isPlayerTouchingBoss(pilot, boss));
    };
    expect([-50, 0, 60].map(isHitAt)).toEqual([true, true, true]);
    const clearPx = 68 + PLAYER.hitbox.heightPx / 2;
    expect([-clearPx, clearPx].map(isHitAt)).toEqual([false, false]);
  });
});
