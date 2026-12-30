import { ENEMIES, FIELD, HOLDING, STEP_SECONDS } from './config';
import { countUp } from './timers';
import type { Course, Enemy, Point } from './types';

export type CourseOf<Kind extends Course['kind']> = Extract<Course, { kind: Kind }>;

export function moveTowards(from: Point, target: Point, speedPxPerSecond: number): Point {
  const distancePx = Math.hypot(target.x - from.x, target.y - from.y);
  const stepPx = speedPxPerSecond * STEP_SECONDS;
  if (distancePx <= stepPx) return { x: target.x, y: target.y };
  const share = stepPx / distancePx;
  return { x: from.x + (target.x - from.x) * share, y: from.y + (target.y - from.y) * share };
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

/** Flies off to the right. Returns nothing once the ship is out of sight. */
export function leave(ship: Enemy): Enemy | undefined {
  const x = ship.x + HOLDING.leaveSpeedPxPerSecond * STEP_SECONDS;
  if (x > FIELD.widthPx + ENEMIES[ship.kind].size.widthPx / 2) return undefined;
  return { ...ship, x, act: { ...ship.act, seconds: ship.act.seconds + STEP_SECONDS } };
}
