import {
  CYCLE_TURNS,
  DIVE,
  DODGER,
  ENEMIES,
  FIELD,
  FLIGHT,
  FORMATION,
  MENDER,
  MITE_CLOUD,
  NEEDLE,
  NEST,
  PHANTOM,
  PINWHEEL,
  SNARE,
  SNIPER,
  SOLO,
  TURRET,
  WARDEN,
} from './config';
import { flightAt } from './flight';
import type {
  Act,
  Course,
  Enemy,
  FlightKind,
  FlightPathName,
  Formation,
  HoldingExtra,
  Point,
  RowKind,
  SoloKind,
} from './types';

/** Ships that fly along a path in single file. */
export interface FlightGroup {
  readonly path: FlightPathName;
  readonly isMirrored: boolean;
  /** From the ship in front to the one at the back. */
  readonly kinds: readonly FlightKind[];
  /** From the start of the wave until the first ship enters. */
  readonly delaySeconds: number;
}

/** An enemy that enters on its own and then follows the rules of its kind. Mites come as a cloud. */
export interface SoloGroup {
  readonly kind: SoloKind;
  /** From the start of the wave until it enters. */
  readonly delaySeconds: number;
  readonly yPx: number;
}

export interface Wave {
  /**
   * The formation's rows from top to bottom, each listed from left to right. Every row of a
   * formation is equally long. A wave without a formation has no rows.
   */
  readonly rows: readonly (readonly (RowKind | 'gap')[])[];
  readonly flights: readonly FlightGroup[];
  /** For each turret, the time from the start of the wave until it enters. */
  readonly turretDelaysSeconds: readonly number[];
  readonly solos: readonly SoloGroup[];
  readonly fireIntervalSeconds: number;
}

export interface NewWave {
  readonly enemies: readonly Enemy[];
  readonly waiting: readonly Enemy[];
  readonly formation: Formation;
  /** The first id that no enemy of the wave has. */
  readonly nextEnemyId: number;
}

const START_OF_CYCLE: Act = { step: 'waiting', seconds: 0 };

/** Places the formation off the right of the field, ready to slide in, and lines up the rest. */
export function createWave({
  rows,
  flights,
  turretDelaysSeconds,
  solos,
  fireIntervalSeconds,
}: Wave): NewWave {
  const centreYPx = (FIELD.playTopPx + FIELD.playBottomPx) / 2;
  const topYPx = centreYPx - ((rows.length - 1) * FORMATION.rowSpacingPx) / 2;
  const columnCount = Math.max(0, ...rows.map((row) => row.length));

  // Gaps take up an id too, so that they don't shift the animation of the ships after them.
  const ships = rows.flatMap((cells, row) =>
    cells.flatMap((kind, column): Enemy[] => {
      const id = row * columnCount + column;
      return kind === 'gap'
        ? []
        : [
            {
              id,
              kind,
              x: FORMATION.spawnXPx + column * FORMATION.columnSpacingPx,
              y: topYPx + row * FORMATION.rowSpacingPx,
              row,
              health: ENEMIES[kind].health,
              course: { kind: 'formation' },
              act: {
                step: 'waiting',
                seconds: 0 - (id % CYCLE_TURNS.count) * CYCLE_TURNS.delaySeconds,
              },
              wardenId: undefined,
            },
          ];
    }),
  );
  const enemies = ships
    .filter(({ kind }) => kind === 'warden')
    .reduce<readonly Enemy[]>(linkToWarden, ships);
  const firstWaitingId = rows.length * columnCount;
  const waiting = [
    ...flights.flatMap(createFlight),
    ...turretDelaysSeconds.map(createTurret),
    ...solos.flatMap(createSolo),
  ].map((enemy, i): Enemy => ({ ...enemy, id: firstWaitingId + i }));

  return {
    enemies,
    waiting,
    formation: {
      motion: { kind: 'arriving', distanceLeftPx: FORMATION.spawnXPx - FORMATION.arrivalXPx },
      startingCount: enemies.length,
      fireCooldownSeconds: fireIntervalSeconds,
      diveCooldownSeconds: DIVE.intervalSeconds,
    },
    nextEnemyId: firstWaitingId + waiting.length,
  };
}

/** Puts a warden's nearest neighbours behind its shield. A warden has no shield of its own. */
function linkToWarden(ships: readonly Enemy[], warden: Enemy): readonly Enemy[] {
  const distancePx = ({ x, y }: Enemy): number => Math.hypot(x - warden.x, y - warden.y);
  const nearest = ships
    .filter(({ kind, wardenId }) => kind !== 'warden' && wardenId === undefined)
    .sort((a, b) => distancePx(a) - distancePx(b))
    .slice(0, WARDEN.shieldedCount);
  return ships.map((ship) => (nearest.includes(ship) ? { ...ship, wardenId: warden.id } : ship));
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
    act: START_OF_CYCLE,
    wardenId: undefined,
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
    act: START_OF_CYCLE,
    wardenId: undefined,
  };
}

function createSolo({ kind, delaySeconds, yPx }: SoloGroup): Omit<Enemy, 'id'>[] {
  // A snare comes down from the top, and everything else comes in from the right.
  const from = kind === 'snare' ? { x: SNARE.holdXPx, y: SNARE.enterYPx } : { x: SOLO.enterXPx, y: yPx };
  return Array.from({ length: kind === 'mite' ? MITE_CLOUD.count : 1 }, (_, slot) => ({
    kind,
    x: from.x + slot * MITE_CLOUD.spacingXPx,
    y: from.y,
    row: 0,
    health: ENEMIES[kind].health,
    course: firstCourse(kind, slot, yPx),
    act: { step: 'waiting', seconds: 0 - delaySeconds },
    wardenId: undefined,
  }));
}

function firstCourse(kind: SoloKind, slot: number, yPx: number): Course {
  switch (kind) {
    case 'needle':
      return { kind: 'lining', chargesLeft: NEEDLE.chargeCount };
    case 'mite':
      return { kind: 'circling', slot, cloudYPx: yPx };
    case 'skipper':
      return { kind: 'jumping', targetYPx: yPx };
    case 'pinwheel':
      return holdingAt({ x: PINWHEEL.holdXPx, y: yPx }, { kind: 'spiral', angleRadians: 0 });
    case 'phantom':
      return holdingAt({ x: PHANTOM.holdXPx, y: yPx });
    case 'dodger':
      return holdingAt(
        { x: DODGER.holdXPx, y: yPx },
        { kind: 'jets', jumpedSeconds: DODGER.jumpCooldownSeconds, direction: 1 },
      );
    case 'snare':
      return holdingAt({ x: SNARE.holdXPx, y: yPx });
    case 'sniper':
      return holdingAt(
        { x: SNIPER.holdXPx, y: yPx },
        { kind: 'aim', angleRadians: Math.PI, direction: 1 },
      );
    case 'mender':
      return holdingAt(
        { x: MENDER.idleXPx, y: yPx },
        { kind: 'repair', homeYPx: yPx, targetId: undefined },
      );
    case 'nest':
      return holdingAt({ x: NEST.holdXPx, y: yPx }, { kind: 'drift', direction: 1 });
    case 'layer':
      return { kind: 'crossing', centreYPx: yPx };
    case 'mimic':
      return { kind: 'drifting' };
  }
}

function holdingAt(holdPoint: Point, extra: HoldingExtra = { kind: 'none' }): Course {
  return { kind: 'holding', holdPoint, stayedSeconds: 0, extra };
}
