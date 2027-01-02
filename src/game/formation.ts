import { BULLET, DIVE, ENEMIES, FIELD, FLIGHT, FORMATION, STEP_SECONDS, TURRET } from './config';
import { healShips } from './defenders';
import { flightAt, flightLengthPx } from './flight';
import { aimedBullet, droneBullet } from './projectiles';
import { nextRandom } from './rng';
import { movesAlone, updateByKind, waitToEnter } from './solos';
import { countDown } from './timers';
import { fireTurrets, moveTurrets } from './turrets';
import type {
  Beam,
  Bullet,
  Enemy,
  EnemyKind,
  Formation,
  GameEvent,
  Hazard,
  Point,
  Shot,
} from './types';

export interface FormationUpdate {
  readonly formation: Formation;
  readonly enemies: readonly Enemy[];
  readonly waiting: readonly Enemy[];
  readonly bullets: readonly Bullet[];
  /** What the enemies left behind in this step. */
  readonly hazards: readonly Hazard[];
  /** The ships that others let out in this step. The caller gives each its id. */
  readonly released: readonly Omit<Enemy, 'id'>[];
  readonly events: readonly GameEvent[];
  readonly seed: number;
  /** True once a ship still in formation has reached the defence line. */
  readonly hasBreached: boolean;
}

export interface FormationScene {
  readonly formation: Formation;
  readonly enemies: readonly Enemy[];
  readonly waiting: readonly Enemy[];
  readonly player: Point;
  /** The player's shots and beams in flight. */
  readonly shots: readonly (Shot | Beam)[];
  readonly seed: number;
  readonly fireIntervalSeconds: number;
  readonly marchSpeedScale: number;
}

/** Moves every enemy of a wave by one step, then lets them fire and dive. */
export function updateFormation(scene: FormationScene): FormationUpdate {
  const { player, shots, enemies } = scene;
  const { formation, ships } = moveFormation(
    scene.formation,
    enemies.filter((enemy) => enemy.course.kind === 'formation'),
    scene.marchSpeedScale,
  );
  const divers = enemies
    .filter((enemy) => enemy.course.kind === 'diving')
    .map((diver) => moveDiver(diver, player))
    .filter((diver) => diver.x > -ENEMIES.diver.size.widthPx / 2);
  const flyers = enemies.flatMap(moveFlyer);
  const turretFire = fireTurrets(moveTurrets(enemies), player);
  const waiting = [
    ...scene.waiting.flatMap(moveFlyer),
    ...moveTurrets(scene.waiting),
    ...scene.waiting.filter(movesAlone).map(waitToEnter),
  ];
  const hasArrived = formation.motion.kind !== 'arriving';

  const volley = fire(
    formation,
    [
      ...(hasArrived ? leftmostArmedShips(ships) : []),
      ...flyers.filter((ship) => canFireInFlight(ship, player)),
    ],
    scene,
  );
  const launch = hasArrived
    ? launchDiver(volley.formation, ships, volley.seed)
    : { formation: volley.formation, ships, seed: volley.seed };
  const seen = { player, shots, enemies, waiting: scene.waiting };
  // The attacks of a formation wait until it has arrived. Ships on their own wait for nobody.
  const marchers = updateByKind(hasArrived ? launch.ships : [], { ...seen, seed: launch.seed });
  const solos = updateByKind(enemies.filter(movesAlone), { ...seen, seed: marchers.seed });
  return {
    formation: launch.formation,
    enemies: healShips(
      [
        ...(hasArrived ? marchers.enemies : launch.ships),
        ...divers,
        ...flyers,
        ...turretFire.turrets,
        ...solos.enemies,
        ...waiting.filter(hasEntered),
      ],
      solos.healedIds,
    ),
    waiting: waiting.filter((enemy) => !hasEntered(enemy)),
    bullets: [...volley.bullets, ...turretFire.bullets, ...marchers.bullets, ...solos.bullets],
    hazards: [...marchers.hazards, ...solos.hazards],
    released: solos.released,
    events: [...marchers.events, ...solos.events],
    seed: solos.seed,
    hasBreached: ships.some((ship) => ship.x <= FIELD.defenceLineXPx),
  };
}

export function marchSpeedPxPerSecond(remainingCount: number, startingCount: number): number {
  const { minMarchSpeedPxPerSecond: min, maxMarchSpeedPxPerSecond: max } = FORMATION;
  if (startingCount <= 1) return max;
  const lostFraction = (startingCount - remainingCount) / (startingCount - 1);
  return min + (max - min) * Math.min(1, lostFraction);
}

function moveFormation(
  formation: Formation,
  ships: readonly Enemy[],
  marchSpeedScale: number,
): { formation: Formation; ships: readonly Enemy[] } {
  const { motion } = formation;
  if (ships.length === 0) {
    // Nothing is left to arrive, so whatever waits for the formation can go ahead.
    return { formation: { ...formation, motion: { kind: 'marching', direction: 1 } }, ships };
  }

  switch (motion.kind) {
    case 'arriving': {
      const distancePx = Math.min(
        motion.distanceLeftPx,
        FORMATION.arrivalSpeedPxPerSecond * STEP_SECONDS,
      );
      const distanceLeftPx = motion.distanceLeftPx - distancePx;
      return {
        formation: {
          ...formation,
          motion:
            distanceLeftPx > 0
              ? { kind: 'arriving', distanceLeftPx }
              : { kind: 'marching', direction: 1 },
        },
        ships: shift(ships, -distancePx, 0),
      };
    }

    case 'marching': {
      const { direction } = motion;
      const ys = ships.map((ship) => ship.y);
      const roomPx =
        direction === 1
          ? FIELD.playBottomPx - FORMATION.groundMarginPx - Math.max(...ys)
          : Math.min(...ys) - FIELD.playTopPx - FORMATION.edgeMarginPx;
      const marchPx =
        marchSpeedPxPerSecond(ships.length, formation.startingCount) *
        marchSpeedScale *
        STEP_SECONDS;
      if (marchPx < roomPx) {
        return { formation, ships: shift(ships, 0, direction * marchPx) };
      }
      return {
        formation: {
          ...formation,
          motion: {
            kind: 'steppingLeft',
            distanceLeftPx: FORMATION.stepLeftPx,
            nextDirection: direction === 1 ? -1 : 1,
          },
        },
        ships: shift(ships, 0, direction * roomPx),
      };
    }

    case 'steppingLeft': {
      const distancePx = Math.min(
        motion.distanceLeftPx,
        FORMATION.stepLeftSpeedPxPerSecond * STEP_SECONDS,
      );
      const distanceLeftPx = motion.distanceLeftPx - distancePx;
      return {
        formation: {
          ...formation,
          motion:
            distanceLeftPx > 0
              ? { ...motion, distanceLeftPx }
              : { kind: 'marching', direction: motion.nextDirection },
        },
        ships: shift(ships, -distancePx, 0),
      };
    }
  }
}

function shift(ships: readonly Enemy[], xPx: number, yPx: number): Enemy[] {
  return ships.map((ship) => ({ ...ship, x: ship.x + xPx, y: ship.y + yPx }));
}

/** A diver always keeps flying left, so it either hits the player or leaves the field. */
function moveDiver(diver: Enemy, player: Point): Enemy {
  const maxYPx = DIVE.maxVerticalSpeedPxPerSecond * STEP_SECONDS;
  return {
    ...diver,
    x: diver.x - DIVE.speedPxPerSecond * STEP_SECONDS,
    y: diver.y + Math.max(-maxYPx, Math.min(maxYPx, player.y - diver.y)),
  };
}

/** Moves a flying ship along its path, and drops it at the end. Every other enemy is left out. */
function moveFlyer(enemy: Enemy): Enemy[] {
  const { course } = enemy;
  if (course.kind !== 'flying') return [];
  const distancePx = course.distancePx + FLIGHT.speedPxPerSecond * STEP_SECONDS;
  if (distancePx >= flightLengthPx(course.path)) return [];
  const { x, y } = flightAt(course.path, course.isMirrored, distancePx);
  return [{ ...enemy, x, y, course: { ...course, distancePx } }];
}

function hasEntered({ x, course, act }: Enemy): boolean {
  switch (course.kind) {
    case 'flying':
      return course.distancePx >= 0;
    case 'ground':
      return x <= TURRET.enterXPx;
    default:
      return act.seconds >= 0;
  }
}

/** Only gunners fire in flight, because a drone's bullet would hide on top of the drone. */
function canFireInFlight(ship: Enemy, player: Point): boolean {
  return (
    ship.kind === 'gunner' &&
    ship.x < FIELD.widthPx &&
    ship.y > FLIGHT.minFireYPx &&
    ship.x > player.x
  );
}

function fire(
  formation: Formation,
  shooters: readonly Enemy[],
  scene: FormationScene,
): { formation: Formation; bullets: Bullet[]; seed: number } {
  const fireCooldownSeconds = countDown(formation.fireCooldownSeconds);
  if (fireCooldownSeconds > 0 || shooters.length === 0) {
    return { formation: { ...formation, fireCooldownSeconds }, bullets: [], seed: scene.seed };
  }
  const { value, nextSeed } = nextRandom(scene.seed);
  const shooter = shooters[Math.floor(value * shooters.length)];
  return {
    formation: { ...formation, fireCooldownSeconds: scene.fireIntervalSeconds },
    bullets: shooter === undefined ? [] : [bulletFrom(shooter, scene.player)],
    seed: nextSeed,
  };
}

/** The ships that take turns to fire for their row. The ship behind any other kind fires instead. */
const ROW_GUN_KINDS: ReadonlySet<EnemyKind> = new Set<EnemyKind>(['drone', 'gunner', 'brood']);

/** The leftmost ship of each row that has a gun for it. */
function leftmostArmedShips(ships: readonly Enemy[]): Enemy[] {
  const byRow = new Map<number, Enemy>();
  for (const ship of ships) {
    if (!ROW_GUN_KINDS.has(ship.kind)) continue;
    const current = byRow.get(ship.row);
    if (current === undefined || ship.x < current.x) byRow.set(ship.row, ship);
  }
  return [...byRow.values()];
}

function bulletFrom(ship: Enemy, player: Point): Bullet {
  if (ship.kind === 'gunner') return aimedBullet(ship, player, BULLET.gunnerSpeedPxPerSecond);
  return droneBullet(ship);
}

function launchDiver(
  formation: Formation,
  ships: readonly Enemy[],
  seed: number,
): { formation: Formation; ships: readonly Enemy[]; seed: number } {
  const diveCooldownSeconds = countDown(formation.diveCooldownSeconds);
  const waiting = ships.filter((ship) => ship.kind === 'diver');
  if (diveCooldownSeconds > 0 || waiting.length === 0) {
    return { formation: { ...formation, diveCooldownSeconds }, ships, seed };
  }
  const { value, nextSeed } = nextRandom(seed);
  const chosen = waiting[Math.floor(value * waiting.length)];
  return {
    formation: { ...formation, diveCooldownSeconds: DIVE.intervalSeconds },
    ships: ships.map((ship) =>
      ship.id === chosen?.id ? { ...ship, course: { kind: 'diving' } } : ship,
    ),
    seed: nextSeed,
  };
}
