import { fireBulwark } from './defenders';
import { fireBombardier } from './shooters';
import { moveMite, moveNeedle, moveSkipper } from './swarm';
import { countUp } from './timers';
import type { Bullet, Enemy, GameEvent, Point } from './types';

/** What the rules of a kind can look at. */
export interface EnemyScene {
  readonly player: Point;
  readonly seed: number;
}

/** What one enemy did in one step. */
export interface EnemyUpdate {
  /** Nothing once the enemy has left for good. */
  readonly enemy: Enemy | undefined;
  readonly bullets?: readonly Bullet[];
  readonly events?: readonly GameEvent[];
  readonly seed: number;
}

export interface GroupUpdate {
  readonly enemies: readonly Enemy[];
  readonly bullets: readonly Bullet[];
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
  const events: GameEvent[] = [];
  for (const enemy of enemies) {
    const update = updateOne(enemy, { ...scene, seed });
    if (update.enemy !== undefined) remaining.push(update.enemy);
    bullets.push(...(update.bullets ?? []));
    events.push(...(update.events ?? []));
    seed = update.seed;
  }
  return { enemies: remaining, bullets, events, seed };
}

function updateOne(enemy: Enemy, scene: EnemyScene): EnemyUpdate {
  switch (enemy.kind) {
    case 'mite':
      return moveMite(enemy, scene);
    case 'needle':
      return moveNeedle(enemy, scene);
    case 'skipper':
      return moveSkipper(enemy, scene);
    case 'bombardier':
      return fireBombardier(enemy, scene);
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
