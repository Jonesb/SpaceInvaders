import { DIVE, ENEMIES, FIELD, FLIGHT, FORMATION, TURRET } from './config';
import { flightAt } from './flight';
import type { Enemy, FlightPathName, Formation, ShipKind } from './types';

/** Ships that fly along a path in single file. */
export interface FlightGroup {
  readonly path: FlightPathName;
  readonly isMirrored: boolean;
  /** From the ship in front to the one at the back. */
  readonly kinds: readonly ShipKind[];
  /** From the start of the wave until the first ship enters. */
  readonly delaySeconds: number;
}

export interface Wave {
  /**
   * The formation's rows from top to bottom, each listed from left to right. Every row of a
   * formation is equally long. A wave without a formation has no rows.
   */
  readonly rows: readonly (readonly (ShipKind | 'gap')[])[];
  readonly flights: readonly FlightGroup[];
  /** For each turret, the time from the start of the wave until it enters. */
  readonly turretDelaysSeconds: readonly number[];
  readonly fireIntervalSeconds: number;
}

export interface NewWave {
  readonly enemies: readonly Enemy[];
  readonly waiting: readonly Enemy[];
  readonly formation: Formation;
}

/** Places the formation off the right of the field, ready to slide in, and lines up the rest. */
export function createWave({
  rows,
  flights,
  turretDelaysSeconds,
  fireIntervalSeconds,
}: Wave): NewWave {
  const centreYPx = (FIELD.playTopPx + FIELD.playBottomPx) / 2;
  const topYPx = centreYPx - ((rows.length - 1) * FORMATION.rowSpacingPx) / 2;
  const columnCount = Math.max(0, ...rows.map((row) => row.length));

  // Gaps take up an id too, so that they don't shift the animation of the ships after them.
  const enemies = rows.flatMap((cells, row) =>
    cells.flatMap((kind, column): Enemy[] =>
      kind === 'gap'
        ? []
        : [
            {
              id: row * columnCount + column,
              kind,
              x: FORMATION.spawnXPx + column * FORMATION.columnSpacingPx,
              y: topYPx + row * FORMATION.rowSpacingPx,
              row,
              health: ENEMIES[kind].health,
              course: { kind: 'formation' },
            },
          ],
    ),
  );
  const firstWaitingId = rows.length * columnCount;

  return {
    enemies,
    waiting: [...flights.flatMap(createFlight), ...turretDelaysSeconds.map(createTurret)].map(
      (enemy, i): Enemy => ({ ...enemy, id: firstWaitingId + i }),
    ),
    formation: {
      motion: { kind: 'arriving', distanceLeftPx: FORMATION.spawnXPx - FORMATION.arrivalXPx },
      startingCount: enemies.length,
      fireCooldownSeconds: fireIntervalSeconds,
      diveCooldownSeconds: DIVE.intervalSeconds,
    },
  };
}

function createFlight({ path, isMirrored, kinds, delaySeconds }: FlightGroup): Omit<Enemy, 'id'>[] {
  const { x, y } = flightAt(path, isMirrored, 0);
  return kinds.map((kind, i) => ({
    kind,
    x,
    y,
    row: 0,
    health: ENEMIES[kind].health,
    course: {
      kind: 'flying',
      path,
      isMirrored,
      distancePx: -delaySeconds * FLIGHT.speedPxPerSecond - i * FLIGHT.spacingPx,
    },
  }));
}

function createTurret(delaySeconds: number): Omit<Enemy, 'id'> {
  return {
    kind: 'turret',
    x: TURRET.enterXPx + delaySeconds * TURRET.scrollSpeedPxPerSecond,
    y: TURRET.yPx,
    row: 0,
    health: ENEMIES.turret.health,
    course: { kind: 'ground', fireCooldownSeconds: TURRET.firstShotSeconds },
  };
}
