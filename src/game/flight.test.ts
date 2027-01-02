import { describe, expect, it } from 'vitest';
import { ENEMIES, FIELD } from './config';
import { FLIGHT_PATHS, flightAt, flightLengthPx } from './flight';
import type { FlightPosition } from './flight';
import type { FlightKind, FlightPathName } from './types';

/** Every way that a wave may use a path. The hook is never mirrored. */
const FLIGHTS = [
  ['ribbon', false],
  ['ribbon', true],
  ['loop', false],
  ['loop', true],
  ['hook', false],
  ['crescent', false],
  ['crescent', true],
] as const;

/** The only ships that a wave can send along a path. */
const FLIGHT_KINDS = ['drone', 'gunner', 'diver'] as const satisfies readonly FlightKind[];

const HALF_SHIP_PX = Math.max(
  ...FLIGHT_KINDS.map((kind) => ENEMIES[kind].size).flatMap(({ widthPx, heightPx }) => [
    widthPx / 2,
    heightPx / 2,
  ]),
);

/** The position at every pixel of a path. */
function trace(path: FlightPathName, isMirrored: boolean): FlightPosition[] {
  return Array.from({ length: flightLengthPx(path) + 1 }, (_, distancePx) =>
    flightAt(path, isMirrored, distancePx),
  );
}

function isOutsidePlay({ x, y }: FlightPosition): boolean {
  return (
    x + HALF_SHIP_PX <= 0 || x - HALF_SHIP_PX >= FIELD.widthPx || y + HALF_SHIP_PX <= FIELD.playTopPx
  );
}

describe.each(FLIGHTS)('the %s path (mirrored: %s)', (path, isMirrored) => {
  const positions = trace(path, isMirrored);

  it('has no jumps in position or heading, and moves the way it points', () => {
    positions.slice(1).forEach((position, i) => {
      const before = positions[i];
      if (before === undefined) throw new Error('Expected an earlier position');
      const [x, y] = [position.x - before.x, position.y - before.y];
      expect(Math.hypot(x, y)).toBeCloseTo(1, 3);
      const turn = position.headingRadians - before.headingRadians;
      expect(Math.abs(turn)).toBeLessThan(0.02);
      const heading = before.headingRadians + turn / 2;
      expect(x).toBeCloseTo(Math.cos(heading), 3);
      expect(y).toBeCloseTo(Math.sin(heading), 3);
    });
  });

  it('starts and ends outside the play area, and is seen in between', () => {
    expect(positions.slice(0, 1).every(isOutsidePlay)).toBe(true);
    expect(positions.slice(-1).every(isOutsidePlay)).toBe(true);
    expect(positions.filter(isOutsidePlay).length).toBeLessThan(positions.length / 4);
  });

  it('stays clear of the ground', () => {
    expect(Math.max(...positions.map(({ y }) => y))).toBeLessThanOrEqual(430);
  });
});

it.each(Object.entries(FLIGHT_PATHS))('the %s path turns by at least 180 degrees', (_, { legs }) => {
  const turned = legs.reduce((total, { turnDegrees }) => total + Math.abs(turnDegrees), 0);
  expect(turned).toBeGreaterThanOrEqual(180);
});

it('a mirrored path is the same path upside down', () => {
  const position = flightAt('loop', false, 700);
  const mirrored = flightAt('loop', true, 700);
  expect(mirrored.x).toBe(position.x);
  expect(mirrored.y).toBe(FIELD.playTopPx + FIELD.playBottomPx - position.y);
  expect(mirrored.headingRadians).toBe(-position.headingRadians);
});
