import type { BossScene, BossUpdate } from './boss';
import { BOSSES, COIL, STEP_SECONDS } from './config';
import { driftVertically } from './courses';
import { bulletAtAngle } from './projectiles';
import { countDown } from './timers';
import type { Bullet, Coil, Point } from './types';

const FULL_TURN_RADIANS = Math.PI * 2;
/** Towards the player's side of the field. */
const LEFT_RADIANS = Math.PI;

/** The same direction as an angle from -π to π, so that half a turn is the furthest from 0. */
function wrapped(radians: number): number {
  return Math.atan2(Math.sin(radians), Math.cos(radians));
}

/** Whether a link of the ring is in this place. The gap between its head and its tail is free. */
export function isInRing({ x, y, radiusPx, gapRadians }: Coil, place: Point): boolean {
  const distancePx = Math.hypot(place.x - x, place.y - y);
  const fromGapRadians = wrapped(Math.atan2(place.y - y, place.x - x) - gapRadians);
  return (
    Math.abs(distancePx - radiusPx) < COIL.ringHalfWidthPx &&
    Math.abs(fromGapRadians) > COIL.gapHalfRadians
  );
}

/** Where each link is and which way it points, starting with the head on one side of the gap. */
export function coilLinks({ x, y, radiusPx, gapRadians }: Coil): readonly (Point & { radians: number })[] {
  return Array.from({ length: COIL.linkCount }, (_, i) => {
    const radians = gapRadians + COIL.headRadians + i * COIL.linkSpacingRadians;
    return { x: x + Math.cos(radians) * radiusPx, y: y + Math.sin(radians) * radiusPx, radians };
  });
}

/**
 * Turns its ring, slower while the gap faces the player's side, and fires outwards from the links. From
 * half health down it turns the other way and faster, and the ring loosens and tightens.
 */
export function updateCoil(coil: Coil, { isAngry }: BossScene): BossUpdate {
  const { yPx: y, direction } = driftVertically(
    coil.y,
    coil.direction,
    COIL.driftSpeedPxPerSecond,
    BOSSES.coil,
  );
  const ageSeconds = coil.ageSeconds + STEP_SECONDS;
  const fireCooldownSeconds = countDown(coil.fireCooldownSeconds);
  const moved: Coil = {
    ...coil,
    y,
    direction,
    ageSeconds,
    gapRadians: nextGap(coil, isAngry),
    radiusPx: nextRadius(coil, ageSeconds, isAngry),
  };
  if (fireCooldownSeconds > 0) return { boss: { ...moved, fireCooldownSeconds } };
  return {
    boss: {
      ...moved,
      fireCooldownSeconds: isAngry ? COIL.angryFireIntervalSeconds : COIL.calmFireIntervalSeconds,
    },
    bullets: ringOfBullets(moved, isAngry ? COIL.angryBulletCount : COIL.calmBulletCount),
  };
}

function nextGap({ gapRadians }: Coil, isAngry: boolean): number {
  const isFacingLeft = Math.abs(wrapped(gapRadians - LEFT_RADIANS)) < COIL.slowWithinRadians;
  const fullSpeed = isAngry ? COIL.angryTurnRadiansPerSecond : COIL.calmTurnRadiansPerSecond;
  const speed = fullSpeed * (isFacingLeft ? COIL.slowShare : 1);
  return gapRadians + speed * STEP_SECONDS;
}

function nextRadius({ radiusPx }: Coil, ageSeconds: number, isAngry: boolean): number {
  const targetPx = isAngry
    ? COIL.angryRadiusPx + Math.sin(ageSeconds * COIL.breathRadiansPerSecond) * COIL.breathPx
    : COIL.calmRadiusPx;
  return radiusPx + (targetPx - radiusPx) * COIL.radiusEasePerSecond * STEP_SECONDS;
}

/** Spread evenly along the ring, so that none comes out of the gap. */
function ringOfBullets({ x, y, gapRadians, radiusPx }: Coil, count: number): Bullet[] {
  const spacingRadians = (FULL_TURN_RADIANS - 2 * COIL.headRadians) / (count - 1);
  const distancePx = radiusPx + COIL.muzzleOffsetPx;
  return Array.from({ length: count }, (_, i) => {
    const radians = gapRadians + COIL.headRadians + i * spacingRadians;
    const muzzle = { x: x + Math.cos(radians) * distancePx, y: y + Math.sin(radians) * distancePx };
    return bulletAtAngle(muzzle, radians, COIL.bulletSpeedPxPerSecond);
  });
}
