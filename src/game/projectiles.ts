import { BEAM, BULLET, FIELD, MINE, SHELL, STEP_SECONDS, WEAPONS, WEB } from './config';
import type { SizePx } from './config';
import type { Beam, Bullet, Point, Projectile, Shell, Shot } from './types';

export function projectileSize(projectile: Projectile): SizePx {
  switch (projectile.kind) {
    case 'shot':
      return WEAPONS[projectile.weapon].size;
    case 'beam':
      return BEAM.size;
    case 'bullet':
      return BULLET.size;
    case 'mine':
      return MINE.size;
    case 'shell':
      return SHELL.size;
    case 'web':
      return WEB.size;
  }
}

/** The end of a shot or a beam that gets to things first. */
export function noseOf(projectile: Shot | Beam): Point {
  return { x: projectile.x + projectileSize(projectile).widthPx / 2, y: projectile.y };
}

/** False for everything that enemies fire or leave behind. */
export function isPlayerShot(projectile: Projectile): projectile is Shot | Beam {
  return projectile.kind === 'shot' || projectile.kind === 'beam';
}

/**
 * Moves everything by one step and drops whatever has left the field or run out of range.
 * Shots that can turn do so towards the targets.
 */
export function moveProjectiles(
  projectiles: readonly Projectile[],
  targets: readonly Point[],
): Projectile[] {
  return projectiles
    .map((projectile) => moveProjectile(projectile, targets))
    .filter(isInField)
    .filter(hasRangeLeft);
}

function moveProjectile(projectile: Projectile, targets: readonly Point[]): Projectile {
  switch (projectile.kind) {
    case 'shot':
      return moveShot(turnShot(projectile, targets));
    case 'beam':
      return {
        ...projectile,
        x: projectile.x + BEAM.speedPxPerSecond * STEP_SECONDS,
        cameFrom: noseOf(projectile),
      };
    case 'bullet':
    case 'web':
      return {
        ...projectile,
        x: projectile.x + projectile.velocityXPxPerSecond * STEP_SECONDS,
        y: projectile.y + projectile.velocityYPxPerSecond * STEP_SECONDS,
      };
    case 'mine':
      return { ...projectile, x: projectile.x - MINE.driftSpeedPxPerSecond * STEP_SECONDS };
    case 'shell':
      return moveShell(projectile);
  }
}

/** Follows the arc exactly, so that the shell is at the height it was aimed at when it bursts. */
function moveShell(shell: Shell): Shell {
  const gainPxPerSecond = SHELL.fallPxPerSecondSquared * STEP_SECONDS;
  return {
    ...shell,
    x: shell.x + shell.velocityXPxPerSecond * STEP_SECONDS,
    y: shell.y + (shell.velocityYPxPerSecond + gainPxPerSecond / 2) * STEP_SECONDS,
    velocityYPxPerSecond: shell.velocityYPxPerSecond + gainPxPerSecond,
  };
}

/** Turns a shot towards the nearest target ahead of it, as far as its weapon allows in one step. */
function turnShot(shot: Shot, targets: readonly Point[]): Shot {
  const { turnDegreesPerSecond, speedPxPerSecond } = WEAPONS[shot.weapon];
  if (turnDegreesPerSecond === 0) return shot;

  const distancePx = (target: Point): number => Math.hypot(target.x - shot.x, target.y - shot.y);
  const [nearest] = targets
    .filter((target) => target.x > shot.x)
    .sort((a, b) => distancePx(a) - distancePx(b));
  if (nearest === undefined) return shot;

  // Both angles stay between straight up and straight down, so their difference needs no wrapping.
  const heading = Math.atan2(shot.velocityYPxPerSecond, shot.velocityXPxPerSecond);
  const wanted = Math.atan2(nearest.y - shot.y, nearest.x - shot.x);
  const limit = ((turnDegreesPerSecond * Math.PI) / 180) * STEP_SECONDS;
  const turn = Math.max(-limit, Math.min(limit, wanted - heading));
  return { ...shot, ...velocityAtAngle(heading + turn, speedPxPerSecond) };
}

function moveShot(shot: Shot): Shot {
  const xPx = shot.velocityXPxPerSecond * STEP_SECONDS;
  const yPx = shot.velocityYPxPerSecond * STEP_SECONDS;
  return {
    ...shot,
    x: shot.x + xPx,
    y: shot.y + yPx,
    cameFrom: noseOf(shot),
    rangeLeftPx: shot.rangeLeftPx - Math.hypot(xPx, yPx),
  };
}

function hasRangeLeft(projectile: Projectile): boolean {
  return projectile.kind !== 'shot' || projectile.rangeLeftPx > 0;
}

/** A shell may rise above the top, because it always comes down again. */
function isInField(projectile: Projectile): boolean {
  const { widthPx, heightPx } = projectileSize(projectile);
  return (
    projectile.x + widthPx / 2 > 0 &&
    projectile.x - widthPx / 2 < FIELD.widthPx &&
    (projectile.kind === 'shell' || projectile.y + heightPx / 2 > FIELD.playTopPx) &&
    projectile.y - heightPx / 2 < FIELD.heightPx
  );
}

export function aimedBullet(from: Point, target: Point, speedPxPerSecond: number): Bullet {
  return bulletAtAngle(from, Math.atan2(target.y - from.y, target.x - from.x), speedPxPerSecond);
}

/** Flies straight left. */
export function droneBullet({ x, y }: Point): Bullet {
  return {
    kind: 'bullet',
    x,
    y,
    velocityXPxPerSecond: -BULLET.droneSpeedPxPerSecond,
    velocityYPxPerSecond: 0,
  };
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

/** One bullet at each angle. An angle of 0 is the middle of the fan, which is straight left by default. */
export function fanOfBullets(
  from: Point,
  anglesDegrees: readonly number[],
  speedPxPerSecond: number,
  middleRadians = Math.PI,
): Bullet[] {
  return anglesDegrees.map((degrees) =>
    bulletAtAngle(from, middleRadians + (degrees * Math.PI) / 180, speedPxPerSecond),
  );
}

export function bulletAtAngle(from: Point, angleRadians: number, speedPxPerSecond: number): Bullet {
  return {
    kind: 'bullet',
    x: from.x,
    y: from.y,
    ...velocityAtAngle(angleRadians, speedPxPerSecond),
  };
}
