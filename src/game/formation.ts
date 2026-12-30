import { BULLET, DIVE, ENEMIES, FIELD, FORMATION, STEP_SECONDS } from './config';
import { aimedBullet } from './projectiles';
import { nextRandom } from './rng';
import { countDown } from './timers';
import type { Bullet, Enemy, Formation, Point } from './types';

export interface FormationUpdate {
  readonly formation: Formation;
  readonly enemies: readonly Enemy[];
  readonly bullets: readonly Bullet[];
  readonly seed: number;
  /** True once a ship still in formation has reached the defence line. */
  readonly hasBreached: boolean;
}

export interface FormationScene {
  readonly formation: Formation;
  readonly enemies: readonly Enemy[];
  readonly player: Point;
  readonly seed: number;
  readonly fireIntervalSeconds: number;
  readonly marchSpeedScale: number;
}

/** Moves the formation and its divers by one step, then lets them fire and dive. */
export function updateFormation(scene: FormationScene): FormationUpdate {
  const moved = moveFormation(
    scene.formation,
    scene.enemies.filter((enemy) => !enemy.isDiving),
    scene.marchSpeedScale,
  );
  const divers = scene.enemies
    .filter((enemy) => enemy.isDiving)
    .map((diver) => moveDiver(diver, scene.player))
    .filter((diver) => diver.x > -ENEMIES.diver.size.widthPx / 2);
  const hasBreached = moved.ships.some((ship) => ship.x <= FIELD.defenceLineXPx);

  if (moved.formation.motion.kind === 'arriving') {
    return {
      formation: moved.formation,
      enemies: [...moved.ships, ...divers],
      bullets: [],
      seed: scene.seed,
      hasBreached,
    };
  }

  const volley = fire(moved.formation, moved.ships, scene);
  const launch = launchDiver(volley.formation, moved.ships, volley.seed);
  return {
    formation: launch.formation,
    enemies: [...launch.ships, ...divers],
    bullets: volley.bullets,
    seed: launch.seed,
    hasBreached,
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
  if (ships.length === 0) return { formation, ships };
  const { motion } = formation;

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
          ? FIELD.playBottomPx - FORMATION.edgeMarginPx - Math.max(...ys)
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

function fire(
  formation: Formation,
  ships: readonly Enemy[],
  scene: FormationScene,
): { formation: Formation; bullets: Bullet[]; seed: number } {
  const fireCooldownSeconds = countDown(formation.fireCooldownSeconds);
  const shooters = leftmostArmedShips(ships);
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

/** The leftmost ship of each row. Divers carry no gun, so the ship behind one fires instead. */
function leftmostArmedShips(ships: readonly Enemy[]): Enemy[] {
  const byRow = new Map<number, Enemy>();
  for (const ship of ships) {
    if (ship.kind === 'diver') continue;
    const current = byRow.get(ship.row);
    if (current === undefined || ship.x < current.x) byRow.set(ship.row, ship);
  }
  return [...byRow.values()];
}

function bulletFrom(ship: Enemy, player: Point): Bullet {
  if (ship.kind === 'gunner') return aimedBullet(ship, player, BULLET.gunnerSpeedPxPerSecond);
  return {
    kind: 'bullet',
    x: ship.x,
    y: ship.y,
    velocityXPxPerSecond: -BULLET.droneSpeedPxPerSecond,
    velocityYPxPerSecond: 0,
  };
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
    ships: ships.map((ship) => (ship.id === chosen?.id ? { ...ship, isDiving: true } : ship)),
    seed: nextSeed,
  };
}
