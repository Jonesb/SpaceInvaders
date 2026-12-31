import type { BossScene, BossUpdate } from './boss';
import { BOSSES, BULLET, CARRIER } from './config';
import { driftVertically } from './courses';
import type { BossAttack } from './levels';
import { aimedBullet, bulletAtAngle } from './projectiles';
import { countDown } from './timers';
import type { Carrier } from './types';

/** Drifts up and down and fires a fan now and then. From half health down, it also aims at the player. */
export function updateCarrier(
  carrier: Carrier,
  { player, isAngry }: BossScene,
  attack: BossAttack,
): BossUpdate {
  const { yPx, direction } = driftVertically(
    carrier.y,
    carrier.direction,
    attack.driftSpeedPxPerSecond,
    BOSSES.carrier,
  );
  const moved = { ...carrier, y: yPx, direction };
  const fireCooldownSeconds = countDown(carrier.fireCooldownSeconds);
  if (fireCooldownSeconds > 0) return { boss: { ...moved, fireCooldownSeconds } };

  const muzzle = { x: moved.x + BOSSES.carrier.core.offsetXPx, y: moved.y };
  const fan = attack.fanAnglesDegrees.map((degrees) =>
    bulletAtAngle(muzzle, Math.PI + (degrees * Math.PI) / 180, BULLET.bossFanSpeedPxPerSecond),
  );
  return {
    boss: {
      ...moved,
      fireCooldownSeconds: isAngry
        ? CARRIER.angryFireIntervalSeconds
        : CARRIER.calmFireIntervalSeconds,
    },
    bullets: isAngry ? [...fan, aimedBullet(muzzle, player, BULLET.bossAimedSpeedPxPerSecond)] : fan,
  };
}
