import { updateCarrier } from './carrier';
import { isInRing, updateCoil } from './coil';
import { overlaps } from './collisions';
import {
  BEAM,
  BOSSES,
  CARRIER,
  COIL,
  FIELD,
  PLAYER,
  QUEEN,
  RAM,
  REAPER,
  STEP_SECONDS,
  WEAPONS,
} from './config';
import type { PartBox, SizePx } from './config';
import type { BossAttack } from './levels';
import { canBeHurt } from './player';
import { isPlayerShot, projectileSize, velocityAtAngle } from './projectiles';
import { updateQueen } from './queen';
import { isWingCaseOpen, ramHull, updateRam } from './ram';
import { damageArm, isGuarding, reaperHull, updateReaper, wholeArms } from './reaper';
import { areClawsOpen, stingerHull, updateStinger } from './stinger';
import type {
  ArmSide,
  Beam,
  Boss,
  BossKind,
  Bullet,
  Carrier,
  Coil,
  Enemy,
  GameEvent,
  Player,
  Point,
  Projectile,
  Queen,
  Ram,
  Reaper,
  Shell,
  Shot,
  Stinger,
} from './types';

export function createBoss(kind: 'carrier'): Carrier;
export function createBoss(kind: 'queen'): Queen;
export function createBoss(kind: 'stinger'): Stinger;
export function createBoss(kind: 'ram'): Ram;
export function createBoss(kind: 'reaper'): Reaper;
export function createBoss(kind: 'coil'): Coil;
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
    case 'reaper':
      return {
        ...start,
        kind,
        direction: 1,
        armHealth: { upper: REAPER.armHealth, lower: REAPER.armHealth },
        activeArm: 'upper',
        act: { step: 'raising', seconds: 0 },
      };
    case 'coil':
      return {
        ...start,
        kind,
        direction: 1,
        gapRadians: 0,
        radiusPx: COIL.calmRadiusPx,
        ageSeconds: 0,
        fireCooldownSeconds: COIL.firstFireSeconds,
      };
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
    // Its ring stops shots before they get to the core.
    case 'coil':
      return true;
    case 'stinger':
      return areClawsOpen(boss);
    case 'ram':
      return isWingCaseOpen(boss);
    case 'reaper':
      return !isGuarding(boss);
  }
}

interface Arm {
  readonly side: ArmSide;
  readonly part: BossPart;
}

/** The arms that are still whole. Only a reaper has any. */
function armsOf(boss: Boss): readonly Arm[] {
  if (boss.kind !== 'reaper') return [];
  return wholeArms(boss).map((side) => ({ side, part: partOf(boss, REAPER.arms[side]) }));
}

/** What is worth a shot now: the core while it can be hurt, or else the parts that guard it. */
export function bossTargets(boss: Boss): readonly BossPart[] {
  const core = bossCore(boss);
  return core === undefined ? armsOf(boss).map(({ part }) => part) : [core];
}

/**
 * Everything but an open core that stops shots, apart from the ring of a coil, which isn't made of boxes.
 * The arms of a reaper also take damage.
 */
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
    case 'reaper':
      return reaperHull(boss);
    case 'coil':
      return [];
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
    case 'reaper':
      return updateReaper(boss, scene);
    case 'coil':
      return updateCoil(boss, scene);
  }
}

export interface BossHits {
  readonly boss: Boss;
  readonly projectiles: readonly Projectile[];
  readonly events: readonly GameEvent[];
}

/** Stops shots and beams at the boss. Only an open core and the arms of a reaper take damage. */
export function hitBoss(startingBoss: Boss, startingProjectiles: readonly Projectile[]): BossHits {
  let boss = startingBoss;
  const events: GameEvent[] = [];
  const projectiles = startingProjectiles.filter((projectile) => {
    if (!isPlayerShot(projectile)) return true;
    const hit = hitWith(projectile, boss);
    if (hit === undefined) return true;
    boss = hit.boss;
    events.push(...hit.events);
    return false;
  });
  if (!isBossAngry(startingBoss) && isBossAngry(boss) && boss.health > 0) {
    const { x, y } = corePlace(boss);
    events.push({ kind: 'bossAngered', x, y });
  }
  return { boss, projectiles, events };
}

/** What one shot or beam does to the boss, or nothing if it flies on. */
function hitWith(
  projectile: Shot | Beam,
  boss: Boss,
): { readonly boss: Boss; readonly events: readonly GameEvent[] } | undefined {
  const size = projectileSize(projectile);
  const nose = { x: projectile.x + size.widthPx / 2, y: projectile.y };
  const damage = projectile.kind === 'beam' ? BEAM.damage : WEAPONS[projectile.weapon].damage;
  const touches = (part: BossPart): boolean => overlaps(projectile, size, part, part.size);

  const core = bossCore(boss);
  if (core !== undefined && touches(core)) {
    return {
      boss: { ...boss, health: Math.max(0, boss.health - damage) },
      events: [{ kind: 'coreHit', ...nose, by: projectile.kind }],
    };
  }
  const arm = armsOf(boss).find(({ part }) => touches(part));
  if (boss.kind === 'reaper' && arm !== undefined) {
    const damaged = damageArm(boss, arm.side, damage);
    if (damaged.armHealth[arm.side] > 0) return { boss: damaged, events: [{ kind: 'hit', ...nose }] };
    const { x, y } = arm.part;
    return { boss: damaged, events: [{ kind: 'bossPartBroken', x, y }] };
  }
  if (boss.kind === 'coil') {
    if (!isStoppedByRing(projectile, nose, boss)) return undefined;
    return { boss, events: [{ kind: 'shotBlocked', ...nose }] };
  }
  if (!bossHull(boss).some(touches)) return undefined;
  // Only a boss that hides its core needs to say that now is the wrong moment.
  return { boss, events: core === undefined ? [{ kind: 'shotBlocked', ...nose }] : [] };
}

/**
 * Looks at the nose of a shot, and at the place half a step behind it, because a rail shot flies as far
 * in one step as the ring is wide.
 */
function isStoppedByRing(projectile: Shot | Beam, nose: Point, coil: Coil): boolean {
  const { velocityXPxPerSecond, velocityYPxPerSecond } =
    projectile.kind === 'beam' ? velocityAtAngle(0, BEAM.speedPxPerSecond) : projectile;
  const halfStepSeconds = STEP_SECONDS / 2;
  const behind = {
    x: nose.x - velocityXPxPerSecond * halfStepSeconds,
    y: nose.y - velocityYPxPerSecond * halfStepSeconds,
  };
  return isInRing(coil, nose) || isInRing(coil, behind);
}

/** The ring is wider than the ship is long, so its centre and its corners are enough to look at. */
function isTouchingRing({ x, y }: Point, coil: Coil): boolean {
  const { widthPx, heightPx } = PLAYER.hitbox;
  return [[0, 0], [-1, -1], [-1, 1], [1, -1], [1, 1]].some(([across = 0, down = 0]) =>
    isInRing(coil, { x: x + (across * widthPx) / 2, y: y + (down * heightPx) / 2 }),
  );
}

export function isPlayerTouchingBoss(player: Player, boss: Boss): boolean {
  const core = bossCore(boss);
  const parts = core === undefined ? bossHull(boss) : [...bossHull(boss), core];
  return (
    canBeHurt(player) &&
    (parts.some((part) => overlaps(player, PLAYER.hitbox, part, part.size)) ||
      (boss.kind === 'coil' && isTouchingRing(player, boss)))
  );
}
