import { FIELD } from './config';
import type { FlightPathName, Point } from './types';

/** A straight line, or an arc if it turns. A positive turn is clockwise on the screen. */
interface Leg {
  readonly lengthPx: number;
  readonly turnDegrees: number;
}

interface FlightPath {
  readonly start: Point;
  /** 0 is right, 90 is down and 180 is left. */
  readonly headingDegrees: number;
  readonly legs: readonly Leg[];
}

export const FLIGHT_PATHS: Readonly<Record<FlightPathName, FlightPath>> = {
  /** Weaves across the screen. */
  ribbon: {
    start: { x: 1000, y: 288 },
    headingDegrees: 120,
    legs: [
      { lengthPx: 320, turnDegrees: 120 },
      { lengthPx: 320, turnDegrees: -120 },
      { lengthPx: 320, turnDegrees: 120 },
      { lengthPx: 320, turnDegrees: -120 },
      { lengthPx: 80, turnDegrees: 0 },
    ],
  },
  /** Flies in, circles once and flies on. */
  loop: {
    start: { x: 1000, y: 150 },
    headingDegrees: 180,
    legs: [
      { lengthPx: 420, turnDegrees: 0 },
      { lengthPx: 628, turnDegrees: -360 },
      { lengthPx: 640, turnDegrees: 0 },
    ],
  },
  /** Drops from the top and climbs away. Never mirror it, or its ships come out of the ground. */
  hook: {
    start: { x: 820, y: 8 },
    headingDegrees: 90,
    legs: [
      { lengthPx: 250, turnDegrees: 0 },
      { lengthPx: 377, turnDegrees: 180 },
      { lengthPx: 260, turnDegrees: 0 },
    ],
  },
  /** Flies in, turns and leaves on the right. */
  crescent: {
    start: { x: 1000, y: 146 },
    headingDegrees: 180,
    legs: [
      { lengthPx: 520, turnDegrees: 0 },
      { lengthPx: 408, turnDegrees: -180 },
      { lengthPx: 530, turnDegrees: 0 },
    ],
  },
};

export function flightLengthPx(path: FlightPathName): number {
  return FLIGHT_PATHS[path].legs.reduce((total, leg) => total + leg.lengthPx, 0);
}

export interface FlightPosition extends Point {
  readonly headingRadians: number;
}

/** Where a ship is after flying this far. It stays at the start or the end when it is beyond them. */
export function flightAt(
  path: FlightPathName,
  isMirrored: boolean,
  distancePx: number,
): FlightPosition {
  const { start, headingDegrees, legs } = FLIGHT_PATHS[path];
  let { x, y } = start;
  let headingRadians = toRadians(headingDegrees);
  let leftPx = Math.max(0, distancePx);
  for (const leg of legs) {
    const flownPx = Math.min(leftPx, leg.lengthPx);
    const turn = toRadians(leg.turnDegrees) * (flownPx / leg.lengthPx);
    // The straight line between the two ends of an arc points halfway between their headings.
    const movedPx = turn === 0 ? flownPx : ((2 * flownPx) / turn) * Math.sin(turn / 2);
    x += movedPx * Math.cos(headingRadians + turn / 2);
    y += movedPx * Math.sin(headingRadians + turn / 2);
    headingRadians += turn;
    leftPx -= flownPx;
  }
  return isMirrored
    ? { x, y: FIELD.playTopPx + FIELD.playBottomPx - y, headingRadians: -headingRadians }
    : { x, y, headingRadians };
}

function toRadians(degrees: number): number {
  return (degrees * Math.PI) / 180;
}
