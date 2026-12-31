import type { BossScene, BossUpdate } from './boss';
import { BOSSES, RAM, STEP_SECONDS } from './config';
import type { PartBox } from './config';
import { moveTowards } from './courses';
import { fanOfBullets } from './projectiles';
import { isDue, tickAct } from './timers';
import type { Point, Ram } from './types';

/** How far its wing cases are lifted, from 0 (shut) to 1. */
export function wingCaseOpenness({ step, seconds }: Ram['act']): number {
  switch (step) {
    case 'resting':
      return Math.min(1, seconds / RAM.openingSeconds);
    case 'lining':
      return Math.max(0, 1 - seconds / RAM.closingSeconds);
    case 'warning':
    case 'charging':
    case 'returning':
      return 0;
  }
}

export function isWingCaseOpen({ act }: Ram): boolean {
  return wingCaseOpenness(act) > 0.5;
}

export function ramHull(ram: Ram): readonly PartBox[] {
  return [RAM.head, isWingCaseOpen(ram) ? RAM.openBody : RAM.shutBody];
}

/** The part of the field that a ram is about to charge through, while it warns of it. */
export function chargeBandOf({ x, y, act }: Ram): { from: Point; to: Point } | undefined {
  if (act.step !== 'warning') return undefined;
  return {
    from: { x: 0, y: y - RAM.bandHeightPx / 2 },
    to: { x: x + RAM.bandOffsetXPx, y: y + RAM.bandHeightPx / 2 },
  };
}

/** Lines up with the player, warns, charges, backs away, and then rests with its core showing. */
export function updateRam(ram: Ram, { player, isAngry }: BossScene): BossUpdate {
  const { act, x, y } = ram;
  const { holdXPx, minYPx, maxYPx } = BOSSES.ram;
  switch (act.step) {
    case 'lining': {
      const target = { x: holdXPx, y: Math.max(minYPx, Math.min(maxYPx, player.y)) };
      const boss: Ram = {
        ...ram,
        ...moveTowards(ram, target, RAM.liningSpeedPxPerSecond),
        act: tickAct(act, RAM.liningSeconds, 'warning'),
      };
      const hasLinedUp = boss.act.step === 'warning';
      return { boss, events: hasLinedUp ? [{ kind: 'enemyWarning', x: boss.x, y: boss.y }] : [] };
    }
    case 'warning': {
      const warningSeconds = isAngry ? RAM.angryWarningSeconds : RAM.calmWarningSeconds;
      const next = tickAct(act, warningSeconds, 'charging');
      const hasStarted = next.step === 'charging';
      return {
        boss: { ...ram, act: next },
        events: hasStarted ? [{ kind: 'enemyCharged', x, y }] : [],
      };
    }
    // These two end at a place and not after a time.
    case 'charging': {
      const nextX = x - RAM.chargeSpeedPxPerSecond * STEP_SECONDS;
      const next = nextX <= RAM.turnXPx ? 'returning' : 'charging';
      return { boss: { ...ram, x: nextX, act: { step: next, seconds: 0 } } };
    }
    case 'returning': {
      const nextX = Math.min(holdXPx, x + RAM.returnSpeedPxPerSecond * STEP_SECONDS);
      const next = nextX === holdXPx ? 'resting' : 'returning';
      return { boss: { ...ram, x: nextX, act: { step: next, seconds: 0 } } };
    }
    case 'resting': {
      const muzzle = { x: x + RAM.muzzleOffsetXPx, y };
      const middleRadians = Math.atan2(player.y - muzzle.y, player.x - muzzle.x);
      return {
        boss: { ...ram, act: tickAct(act, RAM.restSeconds, 'lining') },
        bullets: (isAngry ? RAM.angryFanSeconds : RAM.calmFanSeconds)
          .filter((seconds) => isDue(seconds, act))
          .flatMap(() =>
            fanOfBullets(muzzle, RAM.fanAnglesDegrees, RAM.bulletSpeedPxPerSecond, middleRadians),
          ),
      };
    }
  }
}
