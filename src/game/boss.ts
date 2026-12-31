import { updateCarrier } from './carrier';
import { overlaps } from './collisions';
import { BEAM, BOSSES, CARRIER, FIELD, PLAYER, QUEEN, RAM, STEP_SECONDS, WEAPONS } from './config';
import type { PartBox, SizePx } from './config';
import type { BossAttack } from './levels';
import { canBeHurt } from './player';
import { isPlayerShot, projectileSize } from './projectiles';
import { updateQueen } from './queen';
import { isWingCaseOpen, ramHull, updateRam } from './ram';
import { areClawsOpen, stingerHull, updateStinger } from './stinger';
import type {
  Boss,
  BossKind,
  Bullet,
  Carrier,
  Enemy,
  GameEvent,
  Player,
  Point,
  Projectile,
  Queen,
  Ram,
  Shell,
  Stinger,
} from './types';

export function createBoss(kind: 'carrier'): Carrier;
export function createBoss(kind: 'queen'): Queen;
export function createBoss(kind: 'stinger'): Stinger;
export function createBoss(kind: 'ram'): Ram;
export function createBoss(kind: BossKind): Boss;
export function createBoss(kind: BossKind): Boss {
  const { spawnXPx: x, health } = BOSSES[kind];
  const start = { x, y: (FIELD.playTopPx + FIELD.playBottomPx) / 2, health };
  switch (kind) {
    case 'carrier':
      return {
        ...start,
        kind,
        direction: 1,
        fireCooldownSeconds: CARRIER.calmFireIntervalSeconds,
      };
    case 'queen':
      return { ...start, kind, direction: 1, act: { step: 'spitting', seconds: 0 } };
    case 'stinger':
      return { ...start, kind, direction: 1, act: { step: 'waiting', seconds: 0 } };
    case 'ram':
      // Lining up starts with the wing cases coming down. These are down already.
      return { ...start, kind, act: { step: 'lining', seconds: RAM.closingSeconds } };
  }
}

/** A part of a boss, where it is on the field now. */
export interface BossPart extends Point {
  readonly size: SizePx;
}

function partOf(boss: Point, { offsetXPx, offsetYPx, widthPx, heightPx }: PartBox): BossPart {
  return { x: boss.x + offsetXPx, y: boss.y + offsetYPx, size: { widthPx, heightPx } };
}

/** Where the core is, whether or not anything can reach it now. */
export function corePlace(boss: Boss): BossPart {
  return partOf(boss, BOSSES[boss.kind].core);
}

/** The core, for as long as it can be hurt. */
export function bossCore(boss: Boss): BossPart | undefined {
  return isCoreOpen(boss) ? corePlace(boss) : undefined;
}

function isCoreOpen(boss: Boss): boolean {
  switch (boss.kind) {
    case 'carrier':
    case 'queen':
      return true;
    case 'stinger':
      return areClawsOpen(boss);
    case 'ram':
      return isWingCaseOpen(boss);
  }
}

/** Everything that stops shots without taking damage. */
export function bossHull(boss: Boss): readonly BossPart[] {
  return hullBoxes(boss).map((box) => partOf(boss, box));
}

function hullBoxes(boss: Boss): readonly PartBox[] {
  switch (boss.kind) {
    case 'carrier':
      return CARRIER.hull;
    case 'queen':
      return QUEEN.hull;
    case 'stinger':
      return stingerHull(boss);
    case 'ram':
      return ramHull(boss);
  }
}

/** The second phase, from half health down. */
export function isBossAngry(boss: Boss): boolean {
  return boss.health <= BOSSES[boss.kind].health / 2;
}

/** What the rules of one kind of boss can look at. */
export interface BossScene {
  readonly player: Point;
  readonly isAngry: boolean;
}

/** What a boss did in one step. */
export interface BossUpdate {
  readonly boss: Boss;
  readonly bullets?: readonly Bullet[];
  readonly shells?: readonly Shell[];
  /** The ships that it let out. `step.ts` gives each its id. */
  readonly released?: readonly Omit<Enemy, 'id'>[];
  readonly events?: readonly GameEvent[];
}

/** Brings a boss in from the right. Once it is in place, the rules of its own kind take over. */
export function updateBoss(boss: Boss, player: Point, attack: BossAttack): BossUpdate {
  const { holdXPx, arrivalSpeedPxPerSecond } = BOSSES[boss.kind];
  if (boss.x > holdXPx) {
    const x = Math.max(holdXPx, boss.x - arrivalSpeedPxPerSecond * STEP_SECONDS);
    return { boss: { ...boss, x } };
  }
  const scene: BossScene = { player, isAngry: isBossAngry(boss) };
  switch (boss.kind) {
    case 'carrier':
      return updateCarrier(boss, scene, attack);
    case 'queen':
      return updateQueen(boss, scene);
    case 'stinger':
      return updateStinger(boss, scene);
    case 'ram':
      return updateRam(boss, scene);
  }
}

export interface BossHits {
  readonly boss: Boss;
  readonly projectiles: readonly Projectile[];
  readonly events: readonly GameEvent[];
}

/** Stops shots and beams at the boss. Only the ones that reach an open core do damage. */
export function hitBoss(boss: Boss, startingProjectiles: readonly Projectile[]): BossHits {
  const core = bossCore(boss);
  const hull = bossHull(boss);
  let health = boss.health;
  const events: GameEvent[] = [];
  const projectiles = startingProjectiles.filter((projectile) => {
    if (!isPlayerShot(projectile)) return true;
    const size = projectileSize(projectile);
    const noseX = projectile.x + size.widthPx / 2;
    if (core !== undefined && overlaps(projectile, size, core, core.size)) {
      health -= projectile.kind === 'beam' ? BEAM.damage : WEAPONS[projectile.weapon].damage;
      events.push({ kind: 'coreHit', x: noseX, y: projectile.y, by: projectile.kind });
      return false;
    }
    if (!hull.some((part) => overlaps(projectile, size, part, part.size))) return true;
    // Only a boss that hides its core needs to say that now is the wrong moment.
    if (core === undefined) events.push({ kind: 'shotBlocked', x: noseX, y: projectile.y });
    return false;
  });
  const damaged: Boss = { ...boss, health: Math.max(0, health) };
  if (!isBossAngry(boss) && isBossAngry(damaged) && damaged.health > 0) {
    const { x, y } = corePlace(boss);
    events.push({ kind: 'bossAngered', x, y });
  }
  return { boss: damaged, projectiles, events };
}

export function isPlayerTouchingBoss(player: Player, boss: Boss): boolean {
  const core = bossCore(boss);
  const parts = core === undefined ? bossHull(boss) : [...bossHull(boss), core];
  return (
    canBeHurt(player) &&
    parts.some((part) => overlaps(player, PLAYER.hitbox, part, part.size))
  );
}
