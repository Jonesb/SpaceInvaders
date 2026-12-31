import type { BossScene, BossUpdate } from './boss';
import { BOSSES, REAPER } from './config';
import type { PartBox } from './config';
import { driftVertically } from './courses';
import { aimedBullet, bulletAtAngle } from './projectiles';
import { isDue, tickAct } from './timers';
import type { ArmSide, Bullet, GameEvent, Point, Reaper } from './types';

const ARM_SIDES: readonly ArmSide[] = ['upper', 'lower'];

export function wholeArms({ armHealth }: Reaper): readonly ArmSide[] {
  return ARM_SIDES.filter((side) => armHealth[side] > 0);
}

/** It holds both arms in front of its core, until one of them breaks. */
export function isGuarding(reaper: Reaper): boolean {
  return wholeArms(reaper).length === ARM_SIDES.length;
}

export function reaperHull(reaper: Reaper): readonly PartBox[] {
  const arms = wholeArms(reaper).map((side) => REAPER.arms[side]);
  return [...arms, ...REAPER.hull, ...(isGuarding(reaper) ? [BOSSES.reaper.core] : [])];
}

/** Takes hits off an arm. The one that breaks it throws the reaper back. */
export function damageArm(reaper: Reaper, side: ArmSide, damage: number): Reaper {
  const health = Math.max(0, reaper.armHealth[side] - damage);
  return {
    ...reaper,
    armHealth: { ...reaper.armHealth, [side]: health },
    // From there it comes back the way it arrived, and does nothing else until it is in its place.
    x: health === 0 ? reaper.x + REAPER.flinchXPx : reaper.x,
  };
}

/**
 * Raises its arms in turn, and slashes a line of bullets across the half of the field on that side.
 * From half health down it also fires a burst at the player after each slash.
 */
export function updateReaper(reaper: Reaper, { player, isAngry }: BossScene): BossUpdate {
  const { act, activeArm, armHealth } = reaper;
  const { yPx: y, direction } = driftVertically(
    reaper.y,
    reaper.direction,
    REAPER.driftSpeedPxPerSecond,
    BOSSES.reaper,
  );
  const moved = { ...reaper, y, direction };
  const isWhole = armHealth[activeArm] > 0;

  if (act.step === 'raising') {
    const next = tickAct(act, REAPER.raisingSeconds, 'recovering');
    const isSlashing = isWhole && next.step === 'recovering';
    const shoulder = armPlace(moved, activeArm);
    const events: GameEvent[] = [
      ...(isWhole && act.seconds === 0 ? [{ kind: 'enemyWarning', ...shoulder } as const] : []),
      ...(isSlashing ? [{ kind: 'enemyCharged', ...shoulder } as const] : []),
    ];
    return {
      boss: { ...moved, act: next },
      bullets: isSlashing ? slash(moved, activeArm) : [],
      events,
    };
  }

  const next = tickAct(act, REAPER.recoveringSeconds, 'raising');
  const isBurstDue = isAngry && isDue(REAPER.burstSeconds, act);
  return {
    boss: { ...moved, act: next, activeArm: next.step === 'raising' ? nextArm(reaper) : activeArm },
    bullets: isBurstDue ? burst(moved, player) : [],
  };
}

function armPlace({ x, y }: Point, side: ArmSide): Point {
  const { offsetXPx, offsetYPx } = REAPER.arms[side];
  return { x: x + offsetXPx, y: y + offsetYPx };
}

/** The other arm, if it is still there. */
function nextArm(reaper: Reaper): ArmSide {
  const other = reaper.activeArm === 'upper' ? 'lower' : 'upper';
  return reaper.armHealth[other] > 0 ? other : reaper.activeArm;
}

function slash({ x, y }: Point, side: ArmSide): Bullet[] {
  const outwards = side === 'upper' ? -1 : 1;
  return Array.from({ length: REAPER.slashBulletCount }, (_, i) =>
    bulletAtAngle(
      {
        x: x + REAPER.slashOffsetXPx,
        y: y + outwards * (REAPER.slashFirstOffsetYPx + i * REAPER.slashSpacingYPx),
      },
      Math.PI - outwards * i * REAPER.slashSpreadRadians,
      REAPER.slashSpeedPxPerSecond,
    ),
  );
}

/** Three bullets, one behind the other. */
function burst({ x, y }: Point, player: Point): Bullet[] {
  return REAPER.burstOffsetsXPx.map((offsetXPx) =>
    aimedBullet(
      { x: x + offsetXPx, y: y + REAPER.burstOffsetYPx },
      player,
      REAPER.burstSpeedPxPerSecond,
    ),
  );
}
