import { ENEMIES, FIELD, HOLDING, STEP_SECONDS } from './config';
import { velocityAtAngle } from './projectiles';
import { countUp } from './timers';
import type { Course, Enemy, Point, VerticalDirection } from './types';

export type CourseOf<Kind extends Course['kind']> = Extract<Course, { kind: Kind }>;

export function moveTowards(from: Point, target: Point, speedPxPerSecond: number): Point {
  const distancePx = Math.hypot(target.x - from.x, target.y - from.y);
  const stepPx = speedPxPerSecond * STEP_SECONDS;
  if (distancePx <= stepPx) return { x: target.x, y: target.y };
  const share = stepPx / distancePx;
  return { x: from.x + (target.x - from.x) * share, y: from.y + (target.y - from.y) * share };
}

/** Moves a height up or down by one step, and turns back at either limit. */
export function driftVertically(
  yPx: number,
  direction: VerticalDirection,
  speedPxPerSecond: number,
  { minYPx, maxYPx }: { readonly minYPx: number; readonly maxYPx: number },
): { yPx: number; direction: VerticalDirection } {
  const next = yPx + direction * speedPxPerSecond * STEP_SECONDS;
  return {
    yPx: Math.max(minYPx, Math.min(maxYPx, next)),
    direction: next >= maxYPx ? -1 : next <= minYPx ? 1 : direction,
  };
}

/**
 * Moves a ship towards the place that it holds. After its full stay it breaks off whatever it was
 * doing and leaves, so that no wave waits for it for ever.
 */
export function hold(ship: Enemy, course: CourseOf<'holding'>, speedPxPerSecond: number): Enemy {
  const stayedSeconds = countUp(course.stayedSeconds, HOLDING.staySeconds);
  if (stayedSeconds === HOLDING.staySeconds) return startLeaving(ship);
  return {
    ...ship,
    ...moveTowards(ship, course.holdPoint, speedPxPerSecond),
    course: { ...course, stayedSeconds },
  };
}

export function startLeaving(ship: Enemy): Enemy {
  return { ...ship, course: { kind: 'leaving' }, act: { step: 'waiting', seconds: 0 } };
}

/** A charge at where the target is now. */
export function chargeAt(
  from: Point,
  target: Point,
  speedPxPerSecond: number,
  chargesLeft: number,
): Course {
  const angle = Math.atan2(target.y - from.y, target.x - from.x);
  return { kind: 'straight', ...velocityAtAngle(angle, speedPxPerSecond), chargesLeft };
}

/**
 * Flies on in a straight line. Returns nothing once the ship has left, which it can do at any edge. Ships
 * enter from beyond the right edge, so one that flies left hasn't left there.
 */
export function flyStraight(ship: Enemy, course: CourseOf<'straight'>): Enemy | undefined {
  const { widthPx, heightPx } = ENEMIES[ship.kind].size;
  const x = ship.x + course.velocityXPxPerSecond * STEP_SECONDS;
  const y = ship.y + course.velocityYPxPerSecond * STEP_SECONDS;
  const hasLeft =
    x < -widthPx / 2 ||
    (x > FIELD.widthPx + widthPx / 2 && course.velocityXPxPerSecond > 0) ||
    y < FIELD.playTopPx - heightPx / 2 ||
    y > FIELD.heightPx + heightPx / 2;
  return hasLeft ? undefined : { ...ship, x, y };
}

/** Flies off to the right. Returns nothing once the ship is out of sight. */
export function leave(ship: Enemy): Enemy | undefined {
  const x = ship.x + HOLDING.leaveSpeedPxPerSecond * STEP_SECONDS;
  if (x > FIELD.widthPx + ENEMIES[ship.kind].size.widthPx / 2) return undefined;
  return { ...ship, x, act: { ...ship.act, seconds: ship.act.seconds + STEP_SECONDS } };
}
