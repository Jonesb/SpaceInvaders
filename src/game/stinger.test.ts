import { describe, expect, it } from 'vitest';
import { bossCore, corePlace, createBoss, hitBoss, isPlayerTouchingBoss } from './boss';
import { BOSSES, SHELL } from './config';
import { createPlayer } from './player';
import { createRun, step } from './step';
import {
  arrived,
  fanAnglesDegrees,
  followBoss,
  inputWith,
  playSteps,
  runOf,
  shotWith,
} from './testHelpers';
import type { Input, Stinger } from './types';

const shut = arrived(createBoss('stinger'));
const open: Stinger = { ...shut, act: { step: 'attacking', seconds: 1 } };
const halfHealth = BOSSES.stinger.health / 2;
const CYCLE_STEPS = 360;
/** The step in which the claws start to open. */
const OPENING = 167;

describe('the stinger', () => {
  it('sways between heights that keep it in the play area', () => {
    const ys = followBoss(shut, 1500).path.map(({ y }) => y);
    expect([Math.min(...ys), Math.max(...ys)]).toEqual([190, 420]);
  });

  it('lobs two shells while its claws are shut: above the player, and below', () => {
    const player = { x: 140, y: 300 };
    const { shells } = followBoss(shut, CYCLE_STEPS, player);
    expect(shells.map(({ stepIndex }) => stepIndex)).toEqual([17, 89]);
    const landings = shells.map(({ shell }) => {
      const { fuseSeconds, velocityXPxPerSecond, velocityYPxPerSecond } = shell;
      const fallPx = (SHELL.fallPxPerSecondSquared * fuseSeconds ** 2) / 2;
      return [
        Math.round(shell.x + velocityXPxPerSecond * fuseSeconds - player.x),
        Math.round(shell.y + velocityYPxPerSecond * fuseSeconds + fallPx - player.y),
      ];
    });
    expect(landings).toEqual([[50, -70], [70, 70]]);
  });

  it('keeps every shell inside the play area', () => {
    const landingYs = [60, 530].flatMap((y) =>
      followBoss(shut, 120, { x: 140, y }).shells.map(({ shell }) => {
        const { fuseSeconds, velocityYPxPerSecond } = shell;
        return shell.y + velocityYPxPerSecond * fuseSeconds + (SHELL.fallPxPerSecondSquared * fuseSeconds ** 2) / 2;
      }),
    );
    expect(Math.min(...landingYs)).toBeCloseTo(80);
    expect(Math.max(...landingYs)).toBeCloseTo(500);
  });

  it('bursts both shells in view, wherever the player is', () => {
    for (const x of [102, 480, 928]) {
      const start = { ...createRun(1), player: { ...createPlayer(60), x }, phase: { kind: 'boss', boss: shut } as const };
      const bursts = playSteps(start, inputWith(), CYCLE_STEPS).events.filter(({ kind }) => kind === 'ringBurst');
      expect(bursts).toHaveLength(2);
      for (const burst of bursts) expect('x' in burst && burst.x).toBeLessThan(960);
    }
  });

  it('then opens its claws for 3 s to fire three fans of three, and starts over', () => {
    const { volleys, shells, events } = followBoss(shut, CYCLE_STEPS + 18);
    expect(volleys.map(({ stepIndex }) => stepIndex - OPENING)).toEqual([36, 84, 132]);
    for (const { bullets } of volleys) {
      expect(fanAnglesDegrees(bullets)).toEqual([-20, 0, 20]);
      for (const bullet of bullets) {
        expect(Math.hypot(bullet.velocityXPxPerSecond, bullet.velocityYPxPerSecond)).toBeCloseTo(220);
      }
    }
    expect(shells.at(-1)?.stepIndex).toBe(CYCLE_STEPS + 17);
    expect(events).toEqual([]);
  });

  it('shows its core only while its claws are more than half open', () => {
    const openSteps = followBoss(shut, CYCLE_STEPS).path.flatMap((boss, i) =>
      bossCore(boss) === undefined ? [] : [i],
    );
    expect(openSteps).toHaveLength((openSteps.at(-1) ?? 0) - (openSteps[0] ?? 0) + 1);
    // 0.25 s to open and 0.2 s to close, with half of each on either side.
    expect([openSteps[0], openSteps.at(-1)]).toEqual([OPENING + 8, OPENING + 180 + 5]);
  });

  it('stops a shot at its shut claws, and lets it through to its core when they are open', () => {
    const { x, y } = corePlace(shut);
    const shot = shotWith({ x: x - 50, y });
    expect(hitBoss(shut, [shot])).toMatchObject({
      boss: { health: 120 },
      projectiles: [],
      events: [{ kind: 'shotBlocked', y }],
    });
    // The same shot is still in front of the open claws' core.
    expect(hitBoss(open, [shot])).toMatchObject({ projectiles: [shot], events: [] });
    expect(hitBoss(open, [{ ...shot, x: x - 25 }]).boss.health).toBe(119);
  });

  it('stops a shot at an open claw without a sign, because its core can be hurt', () => {
    const { x, y } = corePlace(open);
    for (const side of [-1, 1]) {
      const shot = shotWith({ x: x - 30, y: y + side * 42 });
      expect(hitBoss(open, [shot])).toMatchObject({ boss: { health: 120 }, projectiles: [], events: [] });
    }
  });

  it('is solid to the player, apart from the way in between its open claws', () => {
    const { x, y } = corePlace(shut);
    const { player } = createRun(1);
    const between = { ...player, x: x - 40, y };
    expect(isPlayerTouchingBoss(between, shut)).toBe(true);
    expect(isPlayerTouchingBoss(between, open)).toBe(false);
    expect(isPlayerTouchingBoss({ ...player, x, y }, open)).toBe(true);
    expect(isPlayerTouchingBoss({ ...player, x: shut.x + 60, y: shut.y + 10 }, open)).toBe(true);
  });

  it('lunges from half health down as its claws open, and announces it', () => {
    const angry: Stinger = { ...shut, health: halfHealth };
    const { path, events } = followBoss(angry, CYCLE_STEPS);
    expect(events).toMatchObject([{ stepIndex: OPENING, event: { kind: 'enemyCharged' } }]);
    expect(path[OPENING]?.x).toBe(810);
    const xs = path.map(({ x }) => x);
    expect(Math.min(...xs)).toBeCloseTo(650, 0);
    // The lunge lasts 1.6 s.
    expect(Math.abs(xs.indexOf(Math.min(...xs)) - (OPENING + 96))).toBeLessThanOrEqual(1);
    expect(xs.at(-1)).toBeGreaterThan(805);
  });

  it('holds its place while it has more than half its health', () => {
    const calm: Stinger = { ...shut, health: halfHealth + 1 };
    expect(new Set(followBoss(calm, CYCLE_STEPS).path.map(({ x }) => x))).toEqual(new Set([810]));
  });

  it('is beaten by moving away from its shells, and then firing at its core while its claws are open', () => {
    const run = { ...createRun(1), phase: { kind: 'boss', boss: shut } } as const;
    /** Waits for the second shell to be on its way, and plays on until its bullets have passed. */
    const lossesWith = (moveY: Input['moveY']): number => {
      const waited = playSteps(run, inputWith(), 90);
      const moved = playSteps(runOf(waited.state), inputWith({ moveY }), 40);
      const passed = playSteps(runOf(moved.state), inputWith(), 70);
      const events = [...waited.events, ...moved.events, ...passed.events];
      return events.filter(({ kind }) => kind === 'playerLost').length;
    };
    expect(lossesWith(0)).toBe(1);
    expect(lossesWith(-1)).toBe(0);

    const level = { ...run.player, x: 500, y: corePlace(open).y };
    const firing = playSteps({ ...run, player: level, phase: { kind: 'boss', boss: open } }, inputWith({ fire: true }), 30);
    expect(firing.events.some(({ kind }) => kind === 'coreHit')).toBe(true);
  });

  it('fires shells that burst into five bullets at 220 px/s in a run', () => {
    const run = { ...createRun(1), phase: { kind: 'boss', boss: shut } } as const;
    const { state } = playSteps(run, inputWith(), 40);
    expect(runOf(state).projectiles).toMatchObject([{ kind: 'shell' }]);
    // 18 steps to the shell and 81 to the burst.
    const bullets = runOf(playSteps(run, inputWith(), 102).state).projectiles.flatMap((projectile) =>
      projectile.kind === 'bullet' ? [projectile] : [],
    );
    expect(bullets).toHaveLength(5);
    for (const { velocityXPxPerSecond, velocityYPxPerSecond } of bullets) {
      expect(Math.hypot(velocityXPxPerSecond, velocityYPxPerSecond)).toBeCloseTo(220);
    }
    expect(step({ kind: 'playing', run }, inputWith()).state).toMatchObject({ run: { projectiles: [] } });
  });
});
