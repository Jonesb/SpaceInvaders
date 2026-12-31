import { describe, expect, it } from 'vitest';
import { bossCore, bossTargets, corePlace, createBoss, hitBoss, isPlayerTouchingBoss } from './boss';
import { BOSSES, REAPER } from './config';
import { createRun } from './step';
import {
  arrived,
  fanAnglesDegrees,
  followBoss,
  inputWith,
  playSteps,
  runOf,
  shotWith,
} from './testHelpers';
import type { ArmSide, Beam, Boss, Reaper, Run } from './types';

const reaper = arrived(createBoss('reaper'));
const withArms = (upper: number, lower: number): Reaper => ({ ...reaper, armHealth: { upper, lower } });
const oneArm = withArms(0, 25);
const angry: Reaper = { ...reaper, health: BOSSES.reaper.health / 2 };
/** An arm goes up for 1 s, and the next one follows 1.1 s after the slash. */
const CYCLE_STEPS = 126;
const SLASH = 59;

const ARM_CENTRES = { upper: { x: 758, y: reaper.y - 46 }, lower: { x: 758, y: reaper.y + 52 } };
const shotAtArm = (side: ArmSide): ReturnType<typeof shotWith> => shotWith(ARM_CENTRES[side]);

function armHealthOf(boss: Boss): Reaper['armHealth'] {
  if (boss.kind !== 'reaper') throw new Error(`Expected a reaper, but got a ${boss.kind}`);
  return boss.armHealth;
}

describe('the reaper', () => {
  it('sways at 40 px/s between heights that keep it in the play area', () => {
    const ys = followBoss(reaper, 1500).path.map(({ y }) => y);
    expect([Math.min(...ys), Math.max(...ys)]).toEqual([180, 410]);
    expect((ys[59] ?? NaN) - reaper.y).toBeCloseTo(40);
  });

  it('raises its arms in turn, for 1 s before each slash', () => {
    const { events, volleys } = followBoss(reaper, CYCLE_STEPS * 3);
    const [upperWarning, slashing, lowerWarning, lowerSlashing] = events;
    expect(events.map(({ stepIndex, event }) => [stepIndex, event.kind])).toEqual([
      [0, 'enemyWarning'],
      [SLASH, 'enemyCharged'],
      [CYCLE_STEPS, 'enemyWarning'],
      [CYCLE_STEPS + SLASH, 'enemyCharged'],
      [CYCLE_STEPS * 2, 'enemyWarning'],
      [CYCLE_STEPS * 2 + SLASH, 'enemyCharged'],
    ]);
    expect(volleys.map(({ stepIndex }) => stepIndex)).toEqual([SLASH, CYCLE_STEPS + SLASH, CYCLE_STEPS * 2 + SLASH]);
    // It moves by less than 100 px in this time, which is the distance between the arms.
    const heightOf = (found: (typeof events)[number] | undefined): number =>
      found !== undefined && 'y' in found.event ? found.event.y : NaN;
    expect(heightOf(upperWarning)).toBeLessThan(reaper.y);
    expect(heightOf(slashing)).toBeLessThan(reaper.y);
    expect(heightOf(lowerWarning)).toBeGreaterThan(reaper.y + 52);
    expect(heightOf(lowerSlashing)).toBeGreaterThan(reaper.y + 52);
  });

  it('slashes 8 bullets across the half of the field on the side of the arm', () => {
    const { volleys, path } = followBoss(reaper, CYCLE_STEPS * 2);
    const [upper, lower] = volleys.map(({ stepIndex, bullets }) => ({
      offsets: bullets.map(({ y }) => Math.round(y - (path[stepIndex]?.y ?? NaN))),
      angles: fanAnglesDegrees(bullets),
      bullets,
    }));
    expect(upper?.offsets).toEqual([-16, -29, -42, -55, -68, -81, -94, -107]);
    expect(lower?.offsets).toEqual([16, 29, 42, 55, 68, 81, 94, 107]);
    // They spread by 0.07 radians each, upwards from one arm and downwards from the other.
    expect(upper?.angles).toEqual([0, 4, 8, 12, 16, 20, 24, 28]);
    expect(lower?.angles).toEqual([0, -4, -8, -12, -16, -20, -24, -28]);
    for (const { x, velocityXPxPerSecond, velocityYPxPerSecond } of upper?.bullets ?? []) {
      expect(x).toBe(730);
      expect(Math.hypot(velocityXPxPerSecond, velocityYPxPerSecond)).toBeCloseTo(250);
    }
  });

  it('guards its core while both arms are whole, and says so when a shot reaches it', () => {
    const { x, y } = corePlace(reaper);
    expect(bossCore(reaper)).toBeUndefined();
    expect(hitBoss(reaper, [shotWith({ x: x - 20, y })])).toMatchObject({
      boss: { health: 150 },
      projectiles: [],
      events: [{ kind: 'shotBlocked' }],
    });
    for (const broken of [oneArm, withArms(25, 0), withArms(0, 0)]) {
      expect(hitBoss(broken, [shotWith({ x: x - 20, y })])).toMatchObject({
        boss: { health: 149 },
        events: [{ kind: 'coreHit' }],
      });
    }
  });

  it.each(['upper', 'lower'] as const)('has %s arm health of 25, which only shots at that arm take off', (side) => {
    const other = side === 'upper' ? 'lower' : 'upper';
    const { boss, projectiles, events } = hitBoss(reaper, [shotAtArm(side)]);
    expect(armHealthOf(boss)).toEqual({ [side]: 24, [other]: 25 });
    expect(boss).toMatchObject({ health: 150, x: reaper.x });
    expect(projectiles).toEqual([]);
    expect(events).toMatchObject([{ kind: 'hit', y: ARM_CENTRES[side].y }]);
  });

  it('loses 8 hits of an arm to a beam, and what is left over does nothing to the rest', () => {
    const beam: Beam = { kind: 'beam', volleyId: 0, ...ARM_CENTRES.upper, hitEnemyIds: [] };
    expect(armHealthOf(hitBoss(reaper, [beam]).boss)).toEqual({ upper: 17, lower: 25 });
    expect(hitBoss(withArms(3, 25), [beam]).boss).toMatchObject({
      health: 150,
      armHealth: { upper: 0, lower: 25 },
    });
  });

  it('is thrown back by the shot that breaks an arm, which later shots fly past', () => {
    const shots = [shotAtArm('upper'), shotAtArm('upper')];
    const { boss, projectiles, events } = hitBoss(withArms(1, 25), shots);
    expect(events).toEqual([{ kind: 'bossPartBroken', ...ARM_CENTRES.upper }]);
    expect(projectiles).toEqual(shots.slice(1));
    expect(boss.x).toBe(reaper.x + REAPER.flinchXPx);
    const { path } = followBoss(boss, 5);
    expect(path.map(({ x }) => x).at(-1)).toBe(reaper.x);
    expect(path[3]?.x).toBeGreaterThan(reaper.x);
  });

  it('slashes every time with the arm that is left', () => {
    const { volleys, path } = followBoss({ ...oneArm, activeArm: 'lower' }, CYCLE_STEPS * 3);
    expect(volleys).toHaveLength(3);
    for (const { stepIndex, bullets } of volleys) {
      expect(bullets.every(({ y }) => y > (path[stepIndex]?.y ?? NaN))).toBe(true);
    }
  });

  it('never slashes with an arm that breaks while it is up', () => {
    const { volleys, events, path } = followBoss({ ...oneArm, act: { step: 'raising', seconds: 0.5 } }, CYCLE_STEPS * 2);
    // The rest of this turn is quiet, and the lower arm then takes its full second.
    expect(events.map(({ stepIndex, event }) => [stepIndex, event.kind])).toEqual([
      [96, 'enemyWarning'],
      [96 + SLASH, 'enemyCharged'],
      [96 + CYCLE_STEPS, 'enemyWarning'],
    ]);
    expect(volleys).toHaveLength(1);
    expect(path[96]).toMatchObject({ activeArm: 'lower' });
  });

  it('has nothing left to slash with once both arms are broken', () => {
    const { volleys, events } = followBoss(withArms(0, 0), CYCLE_STEPS * 3);
    expect([volleys, events]).toEqual([[], []]);
  });

  it('adds a burst of 3 bullets at the player from half health down, 0.5 s after each slash', () => {
    const player = { x: 140, y: 480 };
    const calm: Reaper = { ...angry, health: angry.health + 1 };
    expect(followBoss(calm, CYCLE_STEPS, player).volleys).toHaveLength(1);
    const { volleys, path } = followBoss(angry, CYCLE_STEPS, player);
    expect(volleys.map(({ stepIndex }) => stepIndex)).toEqual([SLASH, SLASH + 30]);
    const burst = volleys[1]?.bullets ?? [];
    expect(burst.map(({ x }) => x)).toEqual([770, 788, 806]);
    for (const { x, y, velocityXPxPerSecond, velocityYPxPerSecond } of burst) {
      expect(y).toBe((path[SLASH + 30]?.y ?? NaN) - 60);
      expect(Math.hypot(velocityXPxPerSecond, velocityYPxPerSecond)).toBeCloseTo(260);
      expect(velocityYPxPerSecond / velocityXPxPerSecond).toBeCloseTo((player.y - y) / (player.x - x));
    }
    // It keeps this up without its arms.
    expect(followBoss({ ...angry, armHealth: { upper: 0, lower: 0 } }, CYCLE_STEPS, player).volleys).toHaveLength(1);
  });

  it('is solid to the player, apart from an arm that is gone', () => {
    const { player } = createRun(1);
    const atArm = { ...player, ...ARM_CENTRES.upper, x: ARM_CENTRES.upper.x - 30 };
    expect(isPlayerTouchingBoss(atArm, reaper)).toBe(true);
    expect(isPlayerTouchingBoss(atArm, oneArm)).toBe(false);
    for (const boss of [reaper, oneArm]) {
      for (const [x, y] of [[-10, 4], [20, 60], [-50, -80]] as const) {
        expect(isPlayerTouchingBoss({ ...player, x: boss.x + x, y: boss.y + y }, boss)).toBe(true);
      }
    }
  });

  it('is worth aiming at by its arms, and by its core once one is broken', () => {
    expect(bossTargets(reaper)).toMatchObject([ARM_CENTRES.upper, ARM_CENTRES.lower]);
    expect(bossTargets(oneArm)).toEqual([corePlace(oneArm)]);
  });

  it('is beaten by breaking one arm and then firing at the core', () => {
    const run: Run = {
      ...createRun(1),
      projectiles: [shotWith({ weapon: 'seeker', x: 400, y: reaper.y - 120 })],
      phase: { kind: 'boss', boss: withArms(2, 25) },
    };
    // The seeker turns towards the arm.
    const { state, events } = playSteps(run, inputWith(), 60);
    expect(events.map(({ kind }) => kind)).toContain('bossPartBroken');
    const { phase } = runOf(state);
    if (phase.kind !== 'boss') throw new Error('Expected the fight to go on');
    const core = bossCore(phase.boss);
    expect(core).toBeDefined();
    const shot = shotWith({ x: core?.x ?? NaN, y: core?.y ?? NaN });
    expect(hitBoss(phase.boss, [shot]).boss.health).toBe(149);
  });
});
