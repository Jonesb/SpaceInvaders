import { BEAM, BULLET, FIELD, STEP_SECONDS, WEAPONS } from './config';
import type { SizePx } from './config';
import type { Bullet, Point, Projectile, Shot } from './types';

export function projectileSize(projectile: Projectile): SizePx {
  switch (projectile.kind) {
    case 'shot':
      return WEAPONS[projectile.weapon].size;
    case 'beam':
      return BEAM.size;
    case 'bullet':
      return BULLET.size;
  }
}

/** Moves everything by one step and drops whatever has left the field or run out of range. */
export function moveProjectiles(projectiles: readonly Projectile[]): Projectile[] {
  return projectiles.map(moveProjectile).filter(isInField).filter(hasRangeLeft);
}

function moveProjectile(projectile: Projectile): Projectile {
  switch (projectile.kind) {
    case 'shot':
      return moveShot(projectile);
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

function moveShot(shot: Shot): Shot {
  const xPx = shot.velocityXPxPerSecond * STEP_SECONDS;
  const yPx = shot.velocityYPxPerSecond * STEP_SECONDS;
  return {
    ...shot,
    x: shot.x + xPx,
    y: shot.y + yPx,
    rangeLeftPx: shot.rangeLeftPx - Math.hypot(xPx, yPx),
  };
}

function hasRangeLeft(projectile: Projectile): boolean {
  return projectile.kind !== 'shot' || projectile.rangeLeftPx > 0;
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

export interface Velocity {
  readonly velocityXPxPerSecond: number;
  readonly velocityYPxPerSecond: number;
}

/** An angle of 0 points right, and a positive angle turns towards the bottom of the screen. */
export function velocityAtAngle(angleRadians: number, speedPxPerSecond: number): Velocity {
  return {
    velocityXPxPerSecond: Math.cos(angleRadians) * speedPxPerSecond,
    velocityYPxPerSecond: Math.sin(angleRadians) * speedPxPerSecond,
  };
}

export function bulletAtAngle(from: Point, angleRadians: number, speedPxPerSecond: number): Bullet {
  return {
    kind: 'bullet',
    x: from.x,
    y: from.y,
    ...velocityAtAngle(angleRadians, speedPxPerSecond),
  };
}
