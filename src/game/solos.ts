import { leave } from './courses';
import { fireBulwark, moveMender, turnMirror } from './defenders';
import { moveLaunchedDrone, moveLink, moveNest, moveTwin } from './heavies';
import { fireBombardier, fireLobber, moveLayer, movePinwheel, moveSniper } from './shooters';
import { moveMite, moveNeedle, moveSkipper } from './swarm';
import { countUp } from './timers';
import { moveDodger, moveMimic, movePhantom, moveSnare } from './tricksters';
import type { Beam, Bullet, Enemy, GameEvent, Hazard, Point, Shot } from './types';

/** What the rules of a kind can look at. */
export interface EnemyScene {
  readonly player: Point;
  /** The player's shots and beams in flight. */
  readonly shots: readonly (Shot | Beam)[];
  /** Every enemy on the field, as it was at the start of the step. */
  readonly enemies: readonly Enemy[];
  /** The enemies that have already moved in this step. */
  readonly moved: readonly Enemy[];
  /** The enemies that still have to enter. */
  readonly waiting: readonly Enemy[];
  readonly seed: number;
}

/** What one enemy did in one step. */
export interface EnemyUpdate {
  /** Nothing once the enemy has left for good. */
  readonly enemy: Enemy | undefined;
  readonly bullets?: readonly Bullet[];
  readonly hazards?: readonly Hazard[];
  readonly events?: readonly GameEvent[];
  /** The ships that it gave one hit back to. */
  readonly healedIds?: readonly number[];
  /** The ships that it let out. `step.ts` gives each its id. */
  readonly released?: readonly Omit<Enemy, 'id'>[];
  readonly seed: number;
}

export interface GroupUpdate {
  readonly enemies: readonly Enemy[];
  readonly bullets: readonly Bullet[];
  readonly hazards: readonly Hazard[];
  readonly events: readonly GameEvent[];
  /** Has a ship once for each hit that it got back. */
  readonly healedIds: readonly number[];
  readonly released: readonly Omit<Enemy, 'id'>[];
  readonly seed: number;
}

/** Whether an enemy goes its own way, and isn't moved by `formation.ts`. */
export function movesAlone({ course }: Enemy): boolean {
  switch (course.kind) {
    case 'formation':
    case 'diving':
    case 'flying':
    case 'ground':
      return false;
    case 'lining':
    case 'straight':
    case 'homing':
    case 'circling':
    case 'jumping':
    case 'crossing':
    case 'drifting':
    case 'linked':
    case 'paired':
    case 'launched':
    case 'holding':
    case 'leaving':
      return true;
  }
}

/** Brings an enemy that waits to enter alone one step closer to its start. */
export function waitToEnter(enemy: Enemy): Enemy {
  return { ...enemy, act: { ...enemy.act, seconds: countUp(enemy.act.seconds, 0) } };
}

/** Applies the rules of each enemy's kind for one step, one enemy after another. */
export function updateByKind(
  enemies: readonly Enemy[],
  scene: Omit<EnemyScene, 'moved'>,
): GroupUpdate {
  let { seed } = scene;
  const remaining: Enemy[] = [];
  const bullets: Bullet[] = [];
  const hazards: Hazard[] = [];
  const events: GameEvent[] = [];
  const healedIds: number[] = [];
  const released: Omit<Enemy, 'id'>[] = [];
  for (const enemy of enemies) {
    const update = updateOne(enemy, { ...scene, moved: remaining, seed });
    if (update.enemy !== undefined) remaining.push(update.enemy);
    bullets.push(...(update.bullets ?? []));
    hazards.push(...(update.hazards ?? []));
    events.push(...(update.events ?? []));
    healedIds.push(...(update.healedIds ?? []));
    released.push(...(update.released ?? []));
    seed = update.seed;
  }
  return { enemies: remaining, bullets, hazards, events, healedIds, released, seed };
}

function updateOne(enemy: Enemy, scene: EnemyScene): EnemyUpdate {
  // Every kind leaves in the same way.
  if (enemy.course.kind === 'leaving') return { enemy: leave(enemy), seed: scene.seed };
  switch (enemy.kind) {
    case 'mite':
      return moveMite(enemy, scene);
    case 'needle':
      return moveNeedle(enemy, scene);
    case 'skipper':
      return moveSkipper(enemy, scene);
    case 'bombardier':
      return fireBombardier(enemy, scene);
    case 'pinwheel':
      return movePinwheel(enemy, scene);
    case 'layer':
      return moveLayer(enemy, scene);
    case 'phantom':
      return movePhantom(enemy, scene);
    case 'dodger':
      return moveDodger(enemy, scene);
    case 'snare':
      return moveSnare(enemy, scene);
    case 'mimic':
      return moveMimic(enemy, scene);
    case 'nest':
      return moveNest(enemy, scene);
    case 'chain':
      return moveLink(enemy, scene);
    case 'twin':
      return moveTwin(enemy, scene);
    case 'sniper':
      return moveSniper(enemy, scene);
    case 'lobber':
      return fireLobber(enemy, scene);
    case 'bulwark':
      return fireBulwark(enemy, scene);
    case 'mirror':
      return turnMirror(enemy, scene);
    case 'mender':
      return moveMender(enemy, scene);
    case 'drone':
      // The rules in `formation.ts` cover every other drone.
      return enemy.course.kind === 'launched'
        ? moveLaunchedDrone(enemy, enemy.course, scene)
        : { enemy, seed: scene.seed };
    case 'warden':
    case 'brood':
    case 'gunner':
    case 'diver':
    case 'turret':
      return { enemy, seed: scene.seed };
  }
}
