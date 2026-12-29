import { BEAM, BULLET, FIELD, SHOT, STEP_SECONDS } from './config';
import type { SizePx } from './config';
import type { Bullet, Point, Projectile } from './types';

export function projectileSize(projectile: Projectile): SizePx {
  switch (projectile.kind) {
    case 'shot':
      return SHOT.size;
    case 'beam':
      return BEAM.size;
    case 'bullet':
      return BULLET.size;
  }
}

/** Moves everything by one step and drops whatever has left the field. */
export function moveProjectiles(projectiles: readonly Projectile[]): Projectile[] {
  return projectiles.map(moveProjectile).filter(isInField);
}

function moveProjectile(projectile: Projectile): Projectile {
  switch (projectile.kind) {
    case 'shot':
      return { ...projectile, x: projectile.x + SHOT.speedPxPerSecond * STEP_SECONDS };
    case 'beam':
      return { ...projectile, x: projectile.x + BEAM.speedPxPerSecond * STEP_SECONDS };
    case 'bullet':
      return {
        ...projectile,
        x: projectile.x + projectile.velocityXPxPerSecond * STEP_SECONDS,
        y: projectile.y + projectile.velocityYPxPerSecond * STEP_SECONDS,
      };
  }
}

function isInField(projectile: Projectile): boolean {
  const { widthPx, heightPx } = projectileSize(projectile);
  return (
    projectile.x + widthPx / 2 > 0 &&
    projectile.x - widthPx / 2 < FIELD.widthPx &&
    projectile.y + heightPx / 2 > FIELD.playTopPx &&
    projectile.y - heightPx / 2 < FIELD.heightPx
  );
}

export function aimedBullet(from: Point, target: Point, speedPxPerSecond: number): Bullet {
  return bulletAtAngle(from, Math.atan2(target.y - from.y, target.x - from.x), speedPxPerSecond);
}

/** An angle of 0 points right, and a positive angle turns towards the bottom of the screen. */
export function bulletAtAngle(from: Point, angleRadians: number, speedPxPerSecond: number): Bullet {
  return {
    kind: 'bullet',
    x: from.x,
    y: from.y,
    velocityXPxPerSecond: Math.cos(angleRadians) * speedPxPerSecond,
    velocityYPxPerSecond: Math.sin(angleRadians) * speedPxPerSecond,
  };
}
