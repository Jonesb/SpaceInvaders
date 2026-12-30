import { overlaps } from './collisions';
import { BEAM, BOSS, BULLET, FIELD, PLAYER, STEP_SECONDS, WEAPONS } from './config';
import type { BossAttack } from './levels';
import { canBeHurt } from './player';
import { aimedBullet, bulletAtAngle, isPlayerShot, projectileSize } from './projectiles';
import { countDown } from './timers';
import type { Boss, Bullet, GameEvent, Player, Point, Projectile } from './types';

export function createBoss(): Boss {
  return {
    x: BOSS.spawnXPx,
    y: (FIELD.playTopPx + FIELD.playBottomPx) / 2,
    health: BOSS.health,
    direction: 1,
    fireCooldownSeconds: BOSS.calmFireIntervalSeconds,
  };
}

export function bossCore(boss: Boss): Point {
  return { x: boss.x + BOSS.coreOffsetXPx, y: boss.y };
}

/** The second phase, from half health down. */
export function isBossAngry(boss: Boss): boolean {
  return boss.health <= BOSS.health / 2;
}

export function updateBoss(
  boss: Boss,
  player: Point,
  attack: BossAttack,
): { boss: Boss; bullets: readonly Bullet[] } {
  if (boss.x > BOSS.arrivalXPx) {
    const x = Math.max(BOSS.arrivalXPx, boss.x - BOSS.arrivalSpeedPxPerSecond * STEP_SECONDS);
    return { boss: { ...boss, x }, bullets: [] };
  }

  const moved = drift(boss, attack.driftSpeedPxPerSecond);
  const fireCooldownSeconds = countDown(boss.fireCooldownSeconds);
  if (fireCooldownSeconds > 0) return { boss: { ...moved, fireCooldownSeconds }, bullets: [] };

  const angry = isBossAngry(boss);
  const muzzle = bossCore(moved);
  const fan = attack.fanAnglesDegrees.map((degrees) =>
    bulletAtAngle(muzzle, Math.PI + (degrees * Math.PI) / 180, BULLET.bossFanSpeedPxPerSecond),
  );
  return {
    boss: {
      ...moved,
      fireCooldownSeconds: angry ? BOSS.angryFireIntervalSeconds : BOSS.calmFireIntervalSeconds,
    },
    bullets: angry ? [...fan, aimedBullet(muzzle, player, BULLET.bossAimedSpeedPxPerSecond)] : fan,
  };
}

function drift(boss: Boss, speedPxPerSecond: number): Boss {
  const top = FIELD.playTopPx + BOSS.hull.heightPx / 2;
  const bottom = FIELD.playBottomPx - BOSS.hull.heightPx / 2;
  const y = boss.y + boss.direction * speedPxPerSecond * STEP_SECONDS;
  if (y >= bottom) return { ...boss, y: bottom, direction: -1 };
  if (y <= top) return { ...boss, y: top, direction: 1 };
  return { ...boss, y };
}

export interface BossHits {
  readonly boss: Boss;
  readonly projectiles: readonly Projectile[];
  readonly events: readonly GameEvent[];
}

/** Stops shots and beams at the boss. Only the ones that reach the core do damage. */
export function hitBoss(boss: Boss, startingProjectiles: readonly Projectile[]): BossHits {
  const core = bossCore(boss);
  let health = boss.health;
  const events: GameEvent[] = [];
  const projectiles = startingProjectiles.filter((projectile) => {
    if (!isPlayerShot(projectile)) return true;
    const size = projectileSize(projectile);
    const noseX = projectile.x + size.widthPx / 2;
    if (overlaps(projectile, size, core, BOSS.core)) {
      health -= projectile.kind === 'beam' ? BEAM.damage : WEAPONS[projectile.weapon].damage;
      events.push({ kind: 'coreHit', x: noseX, y: projectile.y, by: projectile.kind });
      return false;
    }
    return !overlaps(projectile, size, boss, BOSS.hull);
  });
  const damaged: Boss = { ...boss, health: Math.max(0, health) };
  if (!isBossAngry(boss) && isBossAngry(damaged) && damaged.health > 0) {
    events.push({ kind: 'bossAngered', ...core });
  }
  return { boss: damaged, projectiles, events };
}

export function isPlayerTouchingBoss(player: Player, boss: Boss): boolean {
  return (
    canBeHurt(player) &&
    (overlaps(player, PLAYER.hitbox, boss, BOSS.hull) ||
      overlaps(player, PLAYER.hitbox, bossCore(boss), BOSS.core))
  );
}
