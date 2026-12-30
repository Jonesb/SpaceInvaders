import { ENEMIES, STEP_SECONDS, TURRET } from './config';
import { aimedBullet } from './projectiles';
import { countDown } from './timers';
import type { Bullet, Enemy, Point } from './types';

/** Moves the turrets among these enemies left with the ground, and drops the ones that have left. */
export function moveTurrets(enemies: readonly Enemy[]): Enemy[] {
  return enemies
    .filter((enemy) => enemy.course.kind === 'ground')
    .map((turret) => ({ ...turret, x: turret.x - TURRET.scrollSpeedPxPerSecond * STEP_SECONDS }))
    .filter((turret) => turret.x > -ENEMIES.turret.size.widthPx / 2);
}

export interface TurretFire {
  readonly turrets: readonly Enemy[];
  readonly bullets: readonly Bullet[];
}

/** Counts each turret down to its next shot. It takes that shot once it has a fair one. */
export function fireTurrets(enemies: readonly Enemy[], player: Point): TurretFire {
  const bullets: Bullet[] = [];
  const turrets = enemies.map((turret): Enemy => {
    if (turret.course.kind !== 'ground' || turret.x >= TURRET.wakeXPx) return turret;
    const muzzle = turretMuzzle(turret);
    const fireCooldownSeconds = countDown(turret.course.fireCooldownSeconds);
    if (fireCooldownSeconds > 0 || !hasFairShot(muzzle, player)) {
      return { ...turret, course: { kind: 'ground', fireCooldownSeconds } };
    }
    bullets.push(aimedBullet(muzzle, player, TURRET.bulletSpeedPxPerSecond));
    return {
      ...turret,
      course: { kind: 'ground', fireCooldownSeconds: TURRET.fireIntervalSeconds },
    };
  });
  return { turrets, bullets };
}

export function turretMuzzle(turret: Point): Point {
  return { x: turret.x, y: turret.y + TURRET.muzzleOffsetYPx };
}

/** A turret never fires at a player it has passed, or at one who is too close to dodge. */
function hasFairShot(muzzle: Point, player: Point): boolean {
  return (
    muzzle.x > player.x &&
    Math.hypot(muzzle.x - player.x, muzzle.y - player.y) >= TURRET.minRangePx
  );
}
