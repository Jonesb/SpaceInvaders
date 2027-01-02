import { bossCore, bossHull, bossTargets, corePlace, isBossAngry } from './boss';
import type { BossPart } from './boss';
import { coilLinks } from './coil';
import { overlaps } from './collisions';
import {
  COIL,
  DIVE,
  ENEMIES,
  FIELD,
  HOMING_MITE,
  MINE,
  NEEDLE,
  PLAYER,
  RAM,
  SHELL,
  SNIPER,
  STEP_SECONDS,
  TWIN,
  WEAPONS,
} from './config';
import type { SizePx } from './config';
import { defenceOf } from './defenders';
import { burstAt } from './hazards';
import { arcOf } from './heavies';
import type { Arc } from './heavies';
import { movePlayer } from './player';
import { isPlayerShot, projectileSize, velocityAtAngle } from './projectiles';
import type { Velocity } from './projectiles';
import { nextRandom } from './rng';
import { isInBeam, lineOfFire } from './shooters';
import type { Ray } from './shooters';
import { steerMite } from './swarm';
import { inputWith } from './testHelpers';
import type {
  Act,
  Boss,
  Bullet,
  Enemy,
  Hazard,
  Input,
  Player,
  Point,
  Run,
  Shell,
  WeaponKind,
} from './types';

export interface Skill {
  readonly aimIntervalSteps: number;
  /** The aim is off by up to this much, either way. */
  readonly aimErrorPx: number;
  /** How much of the target's movement the aim allows for, from 0 to 1. */
  readonly leadShare: number;
  /** Fires only this close to the aim. */
  readonly fireWithinPx: number;
  readonly lookAheadSteps: number;
  readonly noticeChance: number;
  readonly dodgeIntervalSteps: number;
  readonly chaseChance: number;
}

export const SKILLS = {
  weak: {
    aimIntervalSteps: 30,
    aimErrorPx: 50,
    leadShare: 0,
    fireWithinPx: Infinity,
    lookAheadSteps: 14,
    noticeChance: 0.3,
    dodgeIntervalSteps: 6,
    chaseChance: 0.5,
  },
  average: {
    aimIntervalSteps: 15,
    aimErrorPx: 18,
    leadShare: 0.8,
    fireWithinPx: 28,
    lookAheadSteps: 26,
    noticeChance: 0.75,
    dodgeIntervalSteps: 6,
    chaseChance: 0.8,
  },
  strong: {
    aimIntervalSteps: 4,
    aimErrorPx: 5,
    leadShare: 1,
    fireWithinPx: 12,
    lookAheadSteps: 45,
    noticeChance: 1,
    dodgeIntervalSteps: 2,
    chaseChance: 1,
  },
} as const satisfies Record<string, Skill>;

const HOME_X_PX = PLAYER.startXPx;
/** From the front of an open core, or an arm that guards one, to a ship that is close enough for the short-range arc. */
const ARC_DISTANCE_PX = 144;
/** Aimed at the middle of a ram's core, the larger shots would hit its head. */
const RAM_AIM_ABOVE_PX = 10;
/** From the middle of a ram's charge to a place that is safe from it. */
const BESIDE_CHARGE_PX = 100;
const CHASE_FROM_X_PX = 520;

const WAVE_WEAPONS: readonly WeaponKind[] = ['trident', 'seeker', 'burst', 'rail', 'pulse'];
const BOSS_WEAPONS: readonly WeaponKind[] = ['arc', 'rail', 'seeker', 'pulse'];
/** Without the arc, because a ram that is about to charge is not one to be close to. */
const RAM_WEAPONS: readonly WeaponKind[] = ['rail', 'seeker', 'pulse'];

const STEP_PX = PLAYER.speedPxPerSecond * STEP_SECONDS;
/** Stops the ship from shaking around a position that it can't match exactly. */
const CLOSE_ENOUGH_PX = 4;

const DIRECTIONS: readonly Point[] = [-1, 0, 1].flatMap((x) => [-1, 0, 1].map((y) => ({ x, y })));

/** Something moving that costs a life to touch. */
interface Danger extends Point {
  readonly size: SizePx;
  readonly xPerStepPx: number;
  readonly yPerStepPx: number;
  /** How it changes its course, if it does. A shell falls, and the others follow the player. */
  readonly turn: 'diver' | 'mite' | 'shell' | undefined;
  /** Above 0 while it still warns of its move. */
  readonly waitSteps: number;
  /** Whether it can be touched before it moves. The bullets of a shell come out only when it bursts. */
  readonly isHereWhileWaiting: boolean;
}

/** A line that costs a life to be on for a while, counted in steps from now. */
interface Beam {
  readonly line: Ray;
  readonly fromStep: number;
  readonly untilStep: number;
}

interface Dangers {
  readonly moving: readonly Danger[];
  readonly beams: readonly Beam[];
}

/**
 * A stand-in for a person, for measuring how often players of different skill get something.
 * It keeps its own random seed, so the same skill and seed always play the same way.
 */
export function createTestPlayer(skill: Skill, startingSeed: number): (run: Run) => Input {
  let seed = startingSeed;
  const random = (): number => {
    const { value, nextSeed } = nextRandom(seed);
    seed = nextSeed;
    return value;
  };

  let stepCount = 0;
  let previous: Run | undefined;
  let aimY: number = PLAYER.startYPx;
  let isChasing = false;
  let dodge: Point | undefined;

  return (run) => {
    const { player } = run;

    if (stepCount % skill.aimIntervalSteps === 0) {
      const target = targetOf(run);
      if (target !== undefined) {
        const { speedPxPerSecond } = WEAPONS[run.arsenal.selected];
        const flightSteps = (target.x - player.x) / (speedPxPerSecond * STEP_SECONDS);
        const movedPx = leadOf(target, run, previous).y * flightSteps * skill.leadShare;
        aimY = target.y + movedPx + (random() * 2 - 1) * skill.aimErrorPx;
      }
    }

    const [pickup] = run.pickups;
    if (pickup !== undefined && previous?.pickups.length === 0) {
      isChasing = random() < skill.chaseChance;
    }
    const isCatching = pickup !== undefined && isChasing && pickup.x < CHASE_FROM_X_PX;

    const weapon = preferredWeapon(run);
    const goal: Point = {
      x: weapon === 'arc' ? arcXPx(run) : HOME_X_PX,
      y: isCatching ? pickup.y : aimY,
    };

    if (stepCount % skill.dodgeIntervalSteps === 0) {
      dodge =
        random() < skill.noticeChance
          ? chooseDodge(
              player,
              goal,
              { moving: dangersIn(run, previous), beams: run.enemies.flatMap(beamsFrom) },
              skill.lookAheadSteps,
            )
          : undefined;
    }
    const direction = dodge ?? towards(player, goal);

    stepCount += 1;
    previous = run;
    return inputWith({
      moveX: direction.x,
      moveY: direction.y,
      // Shots at a boss that hides its core would only be wasted.
      fire: hasOpenTarget(run) && Math.abs(player.y - aimY) <= skill.fireWithinPx,
      nextWeapon: run.arsenal.selected !== weapon,
    });
  };
}

type Target = Point & { readonly id?: number };

/** The part of a boss that is worth a shot now, if there is one. Of two arms, the upper one. */
function openPart({ phase }: Run): BossPart | undefined {
  return phase.kind === 'boss' ? bossTargets(phase.boss)[0] : undefined;
}

/** The leftmost enemy ahead that a shot can hurt now, or else the leftmost one. Or the place for a boss. */
function targetOf(run: Run): Target | undefined {
  if (run.phase.kind === 'boss') return placeFor(run.phase.boss, run.player);
  const ahead = run.enemies
    .filter((enemy) => enemy.x > run.player.x)
    .sort((a, b) => a.x - b.x);
  return ahead.find((enemy) => defenceOf(enemy, run.enemies) === 'open') ?? ahead[0];
}

/**
 * Level with whatever part of a boss can be hurt, or with its core while nothing can. A ram is
 * different: in the middle while it lines up, to be able to go either way, and then beside its charge.
 */
function placeFor(boss: Boss, player: Point): Target {
  const core = corePlace(boss);
  if (boss.kind !== 'ram') return bossTargets(boss)[0] ?? core;
  switch (boss.act.step) {
    case 'returning':
    case 'resting':
      return { x: core.x, y: core.y - RAM_AIM_ABOVE_PX };
    case 'lining':
      return { x: core.x, y: (FIELD.playTopPx + FIELD.playBottomPx) / 2 };
    case 'warning':
    case 'charging': {
      const [nearest = player.y] = [boss.y - BESIDE_CHARGE_PX, boss.y + BESIDE_CHARGE_PX]
        .filter((y) => y > FIELD.playTopPx && y < FIELD.playBottomPx)
        .sort((a, b) => Math.abs(a - player.y) - Math.abs(b - player.y));
      return { x: core.x, y: nearest };
    }
  }
}

function hasOpenTarget(run: Run): boolean {
  return run.phase.kind !== 'boss' || openPart(run) !== undefined;
}

/** Close to a part that can be hurt, and otherwise back where every weapon but the arc is fired from. */
function arcXPx(run: Run): number {
  const part = openPart(run);
  return part === undefined ? HOME_X_PX : part.x - part.size.widthPx / 2 - ARC_DISTANCE_PX;
}

/**
 * The movement to allow for when aiming. A boss moves as one, whichever part is the target. A ram stands
 * still while its core shows, so there is nothing to allow for.
 */
function leadOf(target: Target, { phase }: Run, previous: Run | undefined): Point {
  if (phase.kind !== 'boss') return movementOf(target, previous);
  if (phase.boss.kind === 'ram' || previous?.phase.kind !== 'boss') return { x: 0, y: 0 };
  return between(corePlace(previous.phase.boss), corePlace(phase.boss));
}

/** How far an enemy moved in the last step. Enemies are told apart by their id. */
function movementOf(enemy: Target, previous: Run | undefined): Point {
  const before = previous?.enemies.find(({ id }) => id === enemy.id);
  return before === undefined ? { x: 0, y: 0 } : between(before, enemy);
}

function between(from: Point, to: Point): Point {
  return { x: to.x - from.x, y: to.y - from.y };
}

function preferredWeapon({ phase, arsenal }: Run): WeaponKind {
  const order =
    phase.kind !== 'boss' ? WAVE_WEAPONS : phase.boss.kind === 'ram' ? RAM_WEAPONS : BOSS_WEAPONS;
  return order.find((weapon) => arsenal.owned.includes(weapon)) ?? 'pulse';
}

function towards(from: Point, goal: Point): Point {
  const along = (distancePx: number): number =>
    Math.abs(distancePx) < CLOSE_ENOUGH_PX ? 0 : Math.sign(distancePx);
  return { x: along(goal.x - from.x), y: along(goal.y - from.y) };
}

function dangersIn(run: Run, previous: Run | undefined): Danger[] {
  const dangers = run.enemies
    .filter((enemy) => defenceOf(enemy, run.enemies) !== 'hidden')
    .map((enemy) => dangerFrom(enemy, movementOf(enemy, previous), run.player));
  for (const enemy of run.enemies) {
    const arc = arcOf(enemy, run.enemies);
    if (arc !== undefined) dangers.push(dangerOfArc(arc, movementOf(enemy, previous)));
  }
  for (const projectile of run.projectiles) {
    if (isPlayerShot(projectile)) continue;
    dangers.push(dangerOf(projectile, 0));
    if (projectile.kind === 'shell') dangers.push(...burstOf(projectile));
  }
  if (run.phase.kind === 'boss') {
    const { boss } = run.phase;
    dangers.push(...dangersOfBoss(boss, previous?.phase.kind === 'boss' ? previous.phase.boss : boss));
  }
  return dangers;
}

/** Everything about a boss that costs a life to touch, and the place where a ram will charge. */
function dangersOfBoss(boss: Boss, before: Boss): Danger[] {
  const core = bossCore(boss);
  const parts = [...bossHull(boss), ...(core === undefined ? [] : [core]), ...ringOf(boss)];
  const dangers = parts.map((part) => ({
    ...part,
    xPerStepPx: boss.x - before.x,
    yPerStepPx: boss.y - before.y,
    turn: undefined,
    waitSteps: 0,
    isHereWhileWaiting: true,
  }));
  if (boss.kind !== 'ram' || (boss.act.step !== 'warning' && boss.act.step !== 'charging')) {
    return dangers;
  }
  const warningSeconds = isBossAngry(boss) ? RAM.angryWarningSeconds : RAM.calmWarningSeconds;
  const secondsLeft = boss.act.step === 'warning' ? warningSeconds - boss.act.seconds : 0;
  return [
    ...dangers,
    {
      x: boss.x / 2,
      y: boss.y,
      size: { widthPx: boss.x, heightPx: RAM.bandHeightPx },
      xPerStepPx: 0,
      yPerStepPx: 0,
      turn: undefined,
      waitSteps: Math.max(0, Math.round(secondsLeft / STEP_SECONDS)),
      isHereWhileWaiting: false,
    },
  ];
}

/** The links of a coil as boxes, because every other danger is one. */
function ringOf(boss: Boss): BossPart[] {
  if (boss.kind !== 'coil') return [];
  const sizePx = 2 * COIL.ringHalfWidthPx;
  return coilLinks(boss).map(({ x, y }) => ({ x, y, size: { widthPx: sizePx, heightPx: sizePx } }));
}

/** The twins are nearly level with each other, so a box around the arc is close enough. */
function dangerOfArc({ from, to }: Arc, movement: Point): Danger {
  const reachPx = 2 * TWIN.arcReachPx;
  return {
    x: (from.x + to.x) / 2,
    y: (from.y + to.y) / 2,
    // The arc measures from the centre of the ship, and a danger from its edge.
    size: {
      widthPx: Math.abs(to.x - from.x) + reachPx - PLAYER.hitbox.widthPx,
      heightPx: Math.abs(to.y - from.y) + reachPx - PLAYER.hitbox.heightPx,
    },
    xPerStepPx: movement.x,
    yPerStepPx: movement.y,
    turn: undefined,
    waitSteps: 0,
    isHereWhileWaiting: true,
  };
}

function dangerOf(projectile: Bullet | Hazard, waitSteps: number): Danger {
  const { velocityXPxPerSecond, velocityYPxPerSecond } = velocityOf(projectile);
  return {
    x: projectile.x,
    y: projectile.y,
    size: projectileSize(projectile),
    xPerStepPx: velocityXPxPerSecond * STEP_SECONDS,
    yPerStepPx: velocityYPxPerSecond * STEP_SECONDS,
    turn: projectile.kind === 'shell' ? 'shell' : undefined,
    waitSteps,
    isHereWhileWaiting: false,
  };
}

/** The bullets that a shell will burst into, waiting at the place where it comes down. */
function burstOf({ x, y, velocityXPxPerSecond, velocityYPxPerSecond, fuseSeconds, burst }: Shell): Danger[] {
  const landing = {
    x: x + velocityXPxPerSecond * fuseSeconds,
    y:
      y +
      velocityYPxPerSecond * fuseSeconds +
      (SHELL.fallPxPerSecondSquared * fuseSeconds ** 2) / 2,
  };
  const waitSteps = Math.round(fuseSeconds / STEP_SECONDS);
  return burstAt(landing, burst).map((bullet) => dangerOf(bullet, waitSteps));
}

/** The beam that a sniper fires now, or would fire if it locked its aim where it points now. */
function beamsFrom(enemy: Enemy): Beam[] {
  const line = lineOfFire(enemy);
  const secondsLeft = secondsToBeam(enemy.act);
  if (line === undefined || secondsLeft === undefined) return [];
  const stepsAt = (seconds: number): number => Math.round(seconds / STEP_SECONDS);
  return [
    {
      line,
      fromStep: stepsAt(secondsLeft) - 1,
      untilStep: stepsAt(secondsLeft + SNIPER.beamSeconds) + 1,
    },
  ];
}

/** Below 0 once the beam has started. Nothing while it has only just gone out. */
function secondsToBeam({ step, seconds }: Act): number | undefined {
  switch (step) {
    case 'waiting':
      return SNIPER.aimSeconds + SNIPER.lockedSeconds - seconds;
    case 'warning':
      return SNIPER.lockedSeconds - seconds;
    case 'attacking':
      return -seconds;
    case 'resting':
      return undefined;
  }
}

function velocityOf(hazard: Bullet | Hazard): Velocity {
  return hazard.kind === 'mine'
    ? { velocityXPxPerSecond: -MINE.driftSpeedPxPerSecond, velocityYPxPerSecond: 0 }
    : hazard;
}

function dangerFrom(enemy: Enemy, movement: Point, player: Point): Danger {
  const { kind, x, y, course, act } = enemy;
  const danger = { x, y, size: ENEMIES[kind].size, waitSteps: 0, isHereWhileWaiting: true };
  if (course.kind === 'homing') {
    return {
      ...danger,
      xPerStepPx: course.velocityXPxPerSecond * STEP_SECONDS,
      yPerStepPx: course.velocityYPxPerSecond * STEP_SECONDS,
      turn: 'mite',
    };
  }
  if (kind === 'needle' && act.step === 'warning') {
    return {
      ...danger,
      xPerStepPx: -NEEDLE.chargeSpeedPxPerSecond * STEP_SECONDS,
      yPerStepPx: 0,
      turn: undefined,
      waitSteps: Math.round((NEEDLE.warningSeconds - act.seconds) / STEP_SECONDS),
    };
  }
  if (kind === 'twin' && act.step === 'warning') {
    // It charges at wherever the player is by then, which is not far from here.
    const angle = Math.atan2(player.y - y, player.x - x);
    const velocity = velocityAtAngle(angle, TWIN.chargeSpeedPxPerSecond);
    return {
      ...danger,
      xPerStepPx: velocity.velocityXPxPerSecond * STEP_SECONDS,
      yPerStepPx: velocity.velocityYPxPerSecond * STEP_SECONDS,
      turn: undefined,
      waitSteps: Math.round((TWIN.warningSeconds - act.seconds) / STEP_SECONDS),
    };
  }
  return {
    ...danger,
    xPerStepPx: movement.x,
    yPerStepPx: movement.y,
    turn: course.kind === 'diving' ? 'diver' : undefined,
  };
}

/** Nothing if the planned move is safe, or else the direction that stays safe for longest. */
function chooseDodge(
  player: Player,
  goal: Point,
  { moving, beams }: Dangers,
  lookAheadSteps: number,
): Point | undefined {
  const dangers = {
    moving: moving.filter((danger) => canMeet(player, danger, lookAheadSteps)),
    beams: beams.filter(({ fromStep }) => fromStep < lookAheadSteps),
  };
  const planned = safeSteps(player, dangers, lookAheadSteps, (at) => towards(at, goal));
  if (planned >= lookAheadSteps) return undefined;

  const [best] = DIRECTIONS.map((direction) => ({
    direction,
    steps: safeSteps(player, dangers, lookAheadSteps, () => direction),
    distancePx: Math.hypot(
      goal.x - player.x - direction.x * STEP_PX,
      goal.y - player.y - direction.y * STEP_PX,
    ),
  })).sort((a, b) => b.steps - a.steps || a.distancePx - b.distancePx);
  return best?.direction;
}

/** Leaves out dangers that are too far away to matter, because checking them all is slow. */
function canMeet(player: Player, danger: Danger, steps: number): boolean {
  const touchingPx = (PLAYER.hitbox.widthPx + danger.size.widthPx) / 2;
  const speedPx =
    danger.turn === 'mite'
      ? HOMING_MITE.speedPxPerSecond * STEP_SECONDS
      : Math.abs(danger.xPerStepPx);
  const closingPx = (STEP_PX + speedPx) * steps;
  return Math.abs(danger.x - player.x) < touchingPx + closingPx;
}

function safeSteps(
  start: Player,
  { moving: startingDangers, beams }: Dangers,
  lookAheadSteps: number,
  chooseDirection: (at: Point) => Point,
): number {
  let at = start;
  let moving = startingDangers;
  for (let i = 0; i < lookAheadSteps; i++) {
    const { x, y } = chooseDirection(at);
    at = movePlayer(at, inputWith({ moveX: x, moveY: y }));
    moving = moving.map((danger) => moveDanger(danger, at));
    if (moving.some((danger) => touches(at, danger))) return i;
    if (beams.some((beam) => isLitAt(beam, i) && isInBeam(at, beam.line))) return i;
  }
  return lookAheadSteps;
}

function touches(player: Player, danger: Danger): boolean {
  return (
    (danger.waitSteps === 0 || danger.isHereWhileWaiting) &&
    overlaps(player, PLAYER.hitbox, danger, danger.size)
  );
}

function isLitAt({ fromStep, untilStep }: Beam, stepIndex: number): boolean {
  return stepIndex >= fromStep && stepIndex < untilStep;
}

function moveDanger(danger: Danger, player: Point): Danger {
  if (danger.waitSteps > 0) return { ...danger, waitSteps: danger.waitSteps - 1 };
  const { xPerStepPx, yPerStepPx } = turned(danger, player);
  return {
    ...danger,
    xPerStepPx,
    yPerStepPx,
    x: danger.x + xPerStepPx,
    y: danger.y + yPerStepPx,
  };
}

function turned(danger: Danger, player: Point): Pick<Danger, 'xPerStepPx' | 'yPerStepPx'> {
  switch (danger.turn) {
    case undefined:
      return danger;
    case 'diver': {
      const limitPx = DIVE.maxVerticalSpeedPxPerSecond * STEP_SECONDS;
      const yPerStepPx = Math.max(-limitPx, Math.min(limitPx, player.y - danger.y));
      return { xPerStepPx: danger.xPerStepPx, yPerStepPx };
    }
    case 'shell':
      return {
        xPerStepPx: danger.xPerStepPx,
        yPerStepPx: danger.yPerStepPx + SHELL.fallPxPerSecondSquared * STEP_SECONDS ** 2,
      };
    case 'mite': {
      const velocity = {
        velocityXPxPerSecond: danger.xPerStepPx / STEP_SECONDS,
        velocityYPxPerSecond: danger.yPerStepPx / STEP_SECONDS,
      };
      const next = steerMite(danger, velocity, player);
      return {
        xPerStepPx: next.velocityXPxPerSecond * STEP_SECONDS,
        yPerStepPx: next.velocityYPxPerSecond * STEP_SECONDS,
      };
    }
  }
}
