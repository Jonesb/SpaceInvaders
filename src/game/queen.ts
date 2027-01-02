import type { BossScene, BossUpdate } from './boss';
import { BOSSES, QUEEN } from './config';
import { driftVertically } from './courses';
import { fanOfBullets } from './projectiles';
import { homingMite } from './swarm';
import { isDue, tickAct } from './timers';
import type { GameEvent, Queen } from './types';

/** Takes turns to fire two fans and to lay three mites. She does more of both from half health down. */
export function updateQueen(queen: Queen, { isAngry }: BossScene): BossUpdate {
  const { act } = queen;
  const { yPx: y, direction } = driftVertically(
    queen.y,
    queen.direction,
    QUEEN.driftSpeedPxPerSecond,
    BOSSES.queen,
  );
  const moved = { ...queen, y, direction };
  if (act.step === 'laying') {
    const tail = { x: queen.x + QUEEN.tailOffsetXPx, y: y + QUEEN.tailOffsetYPx };
    return {
      boss: { ...moved, act: tickAct(act, QUEEN.laySeconds, 'spitting') },
      released: QUEEN.miteSeconds
        .filter((seconds) => isDue(seconds, act))
        .map(() =>
          homingMite(tail, {
            velocityXPxPerSecond: QUEEN.miteVelocityXPxPerSecond,
            velocityYPxPerSecond: QUEEN.miteVelocityYPxPerSecond,
          }),
        ),
    };
  }

  const spitSeconds = isAngry ? QUEEN.angrySpitSeconds : QUEEN.calmSpitSeconds;
  const next = tickAct(act, spitSeconds, 'laying');
  const warning: GameEvent = {
    kind: 'enemyWarning',
    x: queen.x + QUEEN.tailOffsetXPx,
    y: y + QUEEN.tailOffsetYPx,
  };
  return {
    boss: { ...moved, act: next },
    bullets: QUEEN.fanSeconds
      .filter((seconds) => isDue(seconds, act))
      .flatMap(() =>
        fanOfBullets(
          { x: queen.x + QUEEN.muzzleOffsetXPx, y: y + QUEEN.muzzleOffsetYPx },
          isAngry ? QUEEN.angryFanAnglesDegrees : QUEEN.calmFanAnglesDegrees,
          QUEEN.bulletSpeedPxPerSecond,
        ),
      ),
    events: next.step === 'laying' ? [warning] : [],
  };
}
