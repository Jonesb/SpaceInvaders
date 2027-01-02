import {
  CHAIN,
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
import { placeInSweep } from './heavies';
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

/**
 * An enemy that enters on its own and then follows the rules of its kind. Mites come as a cloud, links as
 * a chain and twins as a pair.
 */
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
  const others = [...flights.flatMap(createFlight), ...turretDelaysSeconds.map(createTurret)].map(
    (enemy, i): Enemy => ({ ...enemy, id: firstWaitingId + i }),
  );
  const waiting = solos.reduce<readonly Enemy[]>(
    (before, solo) => [...before, ...createSolo(solo, firstWaitingId + before.length)],
    others,
  );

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

/** Takes the first id that is free, because the enemies of some groups refer to each other. */
function createSolo({ kind, delaySeconds, yPx }: SoloGroup, firstId: number): Enemy[] {
  return Array.from({ length: groupSize(kind) }, (_, slot) => ({
    id: firstId + slot,
    kind,
    ...entryPoint(kind, slot, yPx),
    row: kind === 'twin' ? slot : 0,
    health: ENEMIES[kind].health,
    course: firstCourse(kind, slot, yPx, firstId),
    act: { step: 'waiting', seconds: 0 - delaySeconds },
    wardenId: undefined,
  }));
}

function groupSize(kind: SoloKind): number {
  switch (kind) {
    case 'mite':
      return MITE_CLOUD.count;
    case 'chain':
      return CHAIN.count;
    case 'twin':
      return 2;
    default:
      return 1;
  }
}

/** A snare comes down from the top, and everything else comes in from the right. */
function entryPoint(kind: SoloKind, slot: number, yPx: number): Point {
  switch (kind) {
    case 'snare':
      return { x: SNARE.holdXPx, y: SNARE.enterYPx };
    case 'mite':
      return { x: SOLO.enterXPx + slot * MITE_CLOUD.spacingXPx, y: yPx };
    case 'chain':
      return { x: SOLO.enterXPx + slot * CHAIN.spacingXPx, y: yPx };
    case 'twin':
      return { x: SOLO.enterXPx, y: placeInSweep(slot, yPx, 0).y };
    default:
      return { x: SOLO.enterXPx, y: yPx };
  }
}

function firstCourse(kind: SoloKind, slot: number, yPx: number, firstId: number): Course {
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
    case 'chain':
      return {
        kind: 'linked',
        leaderId: slot === 0 ? undefined : firstId + slot - 1,
        direction: 1,
        velocityYPxPerSecond: 0,
      };
    case 'twin':
      return { kind: 'paired', partnerId: firstId + 1 - slot, centreYPx: yPx };
    case 'layer':
      return { kind: 'crossing', centreYPx: yPx };
    case 'mimic':
      return { kind: 'drifting' };
  }
}

function holdingAt(holdPoint: Point, extra: HoldingExtra = { kind: 'none' }): Course {
  return { kind: 'holding', holdPoint, stayedSeconds: 0, extra };
}
