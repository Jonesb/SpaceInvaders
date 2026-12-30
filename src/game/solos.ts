import { leave } from './courses';
import { fireBulwark } from './defenders';
import { fireBombardier, fireLobber, moveLayer, movePinwheel, moveSniper } from './shooters';
import { moveMite, moveNeedle, moveSkipper } from './swarm';
import { countUp } from './timers';
import { moveDodger, movePhantom, moveSnare } from './tricksters';
import type { Beam, Bullet, Enemy, GameEvent, Hazard, Point, Shot } from './types';

/** What the rules of a kind can look at. */
export interface EnemyScene {
  readonly player: Point;
  /** The player's shots and beams in flight. */
  readonly shots: readonly (Shot | Beam)[];
  readonly seed: number;
}

/** What one enemy did in one step. */
export interface EnemyUpdate {
  /** Nothing once the enemy has left for good. */
  readonly enemy: Enemy | undefined;
  readonly bullets?: readonly Bullet[];
  readonly hazards?: readonly Hazard[];
  readonly events?: readonly GameEvent[];
  readonly seed: number;
}

export interface GroupUpdate {
  readonly enemies: readonly Enemy[];
  readonly bullets: readonly Bullet[];
  readonly hazards: readonly Hazard[];
  readonly events: readonly GameEvent[];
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
export function updateByKind(enemies: readonly Enemy[], scene: EnemyScene): GroupUpdate {
  let { seed } = scene;
  const remaining: Enemy[] = [];
  const bullets: Bullet[] = [];
  const hazards: Hazard[] = [];
  const events: GameEvent[] = [];
  for (const enemy of enemies) {
    const update = updateOne(enemy, { ...scene, seed });
    if (update.enemy !== undefined) remaining.push(update.enemy);
    bullets.push(...(update.bullets ?? []));
    hazards.push(...(update.hazards ?? []));
    events.push(...(update.events ?? []));
    seed = update.seed;
  }
  return { enemies: remaining, bullets, hazards, events, seed };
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
    case 'sniper':
      return moveSniper(enemy, scene);
    case 'lobber':
      return fireLobber(enemy, scene);
    case 'bulwark':
      return fireBulwark(enemy, scene);
    case 'drone':
    case 'brood':
    case 'gunner':
    case 'diver':
    case 'turret':
      return { enemy, seed: scene.seed };
  }
}
