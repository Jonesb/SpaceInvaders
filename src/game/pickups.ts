import { addWeapon } from './arsenal';
import { overlaps } from './collisions';
import { PICKUP, PLAYER, STEP_SECONDS, WEAPON_ORDER } from './config';
import { nextRandom } from './rng';
import type { Arsenal, Enemy, GameEvent, Performance, Pickup, Point, WeaponKind } from './types';

/** The chance that a destroyed enemy leaves a weapon. It takes both accuracy and speed. */
export function dropChance({ hitRate, killSpeed }: Performance): number {
  const { peakChance, minHitRate, fullHitRate } = PICKUP;
  const accuracy = (hitRate - minHitRate) / (fullHitRate - minHitRate);
  return peakChance * Math.min(1, Math.max(0, accuracy)) * killSpeed;
}

/** Drifts pickups left by one step, and drops the ones that nobody caught. */
export function movePickups(pickups: readonly Pickup[]): Pickup[] {
  return pickups
    .map((pickup) => ({ ...pickup, x: pickup.x - PICKUP.driftSpeedPxPerSecond * STEP_SECONDS }))
    .filter((pickup) => pickup.x + PICKUP.size.widthPx / 2 > 0);
}

export interface Collection {
  readonly pickups: readonly Pickup[];
  readonly arsenal: Arsenal;
  readonly events: readonly GameEvent[];
}

/** Any part of the drawn ship can catch a pickup, not just its small hitbox. */
export function collectPickups(scene: {
  readonly pickups: readonly Pickup[];
  readonly player: Point;
  readonly arsenal: Arsenal;
}): Collection {
  const isCaught = (pickup: Pickup): boolean =>
    overlaps(scene.player, PLAYER.drawing, pickup, PICKUP.size);
  const caught = scene.pickups.filter(isCaught);
  return {
    pickups: scene.pickups.filter((pickup) => !isCaught(pickup)),
    arsenal: caught.reduce((arsenal, { weapon }) => addWeapon(arsenal, weapon), scene.arsenal),
    events: caught.map(({ x, y, weapon }) => ({ kind: 'weaponCollected', x, y, weapon })),
  };
}

export interface DropRoll {
  readonly pickups: readonly Pickup[];
  readonly seed: number;
}

/**
 * Rolls once for each destroyed enemy. Only one pickup can be on the field at a time, and it is
 * always a weapon that the player doesn't hold.
 */
export function rollForPickup(
  scene: DropRoll & {
    readonly owned: readonly WeaponKind[];
    readonly destroyed: readonly Enemy[];
    readonly performance: Performance;
  },
): DropRoll {
  const missing = WEAPON_ORDER.filter((weapon) => !scene.owned.includes(weapon));
  let { pickups, seed } = scene;
  for (const { x, y } of scene.destroyed) {
    if (pickups.length > 0 || missing.length === 0) break;
    const roll = nextRandom(seed);
    seed = roll.nextSeed;
    if (roll.value >= dropChance(scene.performance)) continue;

    const choice = nextRandom(seed);
    seed = choice.nextSeed;
    const weapon = missing[Math.floor(choice.value * missing.length)];
    if (weapon !== undefined) pickups = [{ x, y, weapon }];
  }
  return { pickups, seed };
}
