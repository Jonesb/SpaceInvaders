import { updateBoss } from './boss';
import { BEAM, BOSSES, ENEMIES, TURRET, WEAPONS } from './config';
import { flightAt } from './flight';
import { velocityAtAngle } from './projectiles';
import { updateByKind } from './solos';
import type { EnemyScene } from './solos';
import { step } from './step';
import type {
  Beam,
  Boss,
  Bullet,
  Course,
  Enemy,
  FlightPathName,
  GameEvent,
  GameState,
  Hazard,
  Input,
  Point,
  Run,
  Shell,
  Shot,
} from './types';

export function inputWith(changes: Partial<Input> = {}): Input {
  return {
    moveX: 0,
    moveY: 0,
    fire: false,
    charge: false,
    confirm: false,
    pause: false,
    nextWeapon: false,
    previousWeapon: false,
    ...changes,
  };
}

export function enemyWith(changes: Partial<Enemy> = {}): Enemy {
  const kind = changes.kind ?? 'drone';
  return {
    id: 0,
    kind,
    x: 600,
    y: 288,
    row: 0,
    health: ENEMIES[kind].health,
    course: { kind: 'formation' },
    act: { step: 'waiting', seconds: 0 },
    wardenId: undefined,
    ...changes,
  };
}

/** An enemy that has flown this far along a path. */
export function flyerWith(
  course: { readonly path: FlightPathName; readonly distancePx: number; readonly isMirrored?: boolean },
  changes: Partial<Enemy> = {},
): Enemy {
  const { path, distancePx, isMirrored = false } = course;
  const { x, y } = flightAt(path, isMirrored, distancePx);
  return enemyWith({ x, y, course: { kind: 'flying', path, isMirrored, distancePx }, ...changes });
}

export function turretWith(fireCooldownSeconds: number, changes: Partial<Enemy> = {}): Enemy {
  const course: Course = { kind: 'ground', fireCooldownSeconds };
  return enemyWith({ kind: 'turret', y: TURRET.yPx, course, ...changes });
}

/** A shot flying straight right, just as its weapon has fired it. */
export function shotWith(changes: Partial<Shot> = {}): Shot {
  const weapon = changes.weapon ?? 'pulse';
  const { speedPxPerSecond, rangePx } = WEAPONS[weapon];
  const { x = 600, y = 288 } = changes;
  return {
    kind: 'shot',
    weapon,
    volleyId: 0,
    x,
    y,
    ...velocityAtAngle(0, speedPxPerSecond),
    rangeLeftPx: rangePx,
    cameFrom: { x, y },
    hitEnemyIds: [],
    ...changes,
  };
}

/** A beam just as the ship has fired it, with its middle here. */
export function beamAt(x: number, y: number): Beam {
  return {
    kind: 'beam',
    volleyId: 0,
    x,
    y,
    cameFrom: { x: x - BEAM.size.widthPx / 2, y },
    hitEnemyIds: [],
  };
}

export function bulletAt(x: number, y: number): Bullet {
  return { kind: 'bullet', x, y, velocityXPxPerSecond: 0, velocityYPxPerSecond: 0 };
}

/** What the rules of a kind can look at, with nothing in it but the player. */
export function enemySceneWith(
  changes: Partial<Omit<EnemyScene, 'moved'>> = {},
): Omit<EnemyScene, 'moved'> {
  return { player: { x: 140, y: 288 }, shots: [], enemies: [], waiting: [], seed: 1, ...changes };
}

export interface Followed {
  /** After each step, for as long as the enemy is there. */
  readonly path: readonly Enemy[];
  readonly events: readonly { readonly stepIndex: number; readonly event: GameEvent }[];
  readonly shots: readonly { readonly stepIndex: number; readonly bullet: Bullet }[];
  readonly hazards: readonly { readonly stepIndex: number; readonly hazard: Hazard }[];
  readonly seed: number;
}

/** Applies only the rules of an enemy's own kind. The first step has index 0. */
export function follow(
  start: Enemy,
  steps: number,
  player: Point = { x: 140, y: 288 },
  startingSeed = 1,
): Followed {
  let enemies: readonly Enemy[] = [start];
  let seed = startingSeed;
  const path: Enemy[] = [];
  const events: { stepIndex: number; event: GameEvent }[] = [];
  const shots: { stepIndex: number; bullet: Bullet }[] = [];
  const hazards: { stepIndex: number; hazard: Hazard }[] = [];
  for (let stepIndex = 0; stepIndex < steps; stepIndex++) {
    const update = updateByKind(enemies, enemySceneWith({ player, seed }));
    ({ enemies, seed } = update);
    path.push(...enemies);
    events.push(...update.events.map((event) => ({ stepIndex, event })));
    shots.push(...update.bullets.map((bullet) => ({ stepIndex, bullet })));
    hazards.push(...update.hazards.map((hazard) => ({ stepIndex, hazard })));
  }
  return { path, events, shots, hazards, seed };
}

export interface FollowedBoss {
  /** After each step. */
  readonly path: readonly Boss[];
  readonly events: readonly { readonly stepIndex: number; readonly event: GameEvent }[];
  /** Only the steps in which it fired. */
  readonly volleys: readonly { readonly stepIndex: number; readonly bullets: readonly Bullet[] }[];
  readonly shells: readonly { readonly stepIndex: number; readonly shell: Shell }[];
  readonly released: readonly { readonly stepIndex: number; readonly enemy: Omit<Enemy, 'id'> }[];
}

/** A boss that has just come to its place, where its own rules take over. */
export function arrived<Kind extends Boss>(boss: Kind): Kind {
  return { ...boss, x: BOSSES[boss.kind].holdXPx };
}

/** Applies only the rules of a boss. The first step has index 0. */
export function followBoss(
  start: Boss,
  steps: number,
  player: Point = { x: 140, y: 288 },
): FollowedBoss {
  let boss = start;
  const path: Boss[] = [];
  const events: { stepIndex: number; event: GameEvent }[] = [];
  const volleys: { stepIndex: number; bullets: readonly Bullet[] }[] = [];
  const shells: { stepIndex: number; shell: Shell }[] = [];
  const released: { stepIndex: number; enemy: Omit<Enemy, 'id'> }[] = [];
  for (let stepIndex = 0; stepIndex < steps; stepIndex++) {
    const update = updateBoss(boss, player);
    boss = update.boss;
    path.push(boss);
    events.push(...(update.events ?? []).map((event) => ({ stepIndex, event })));
    const { bullets = [] } = update;
    if (bullets.length > 0) volleys.push({ stepIndex, bullets });
    shells.push(...(update.shells ?? []).map((shell) => ({ stepIndex, shell })));
    released.push(...(update.released ?? []).map((enemy) => ({ stepIndex, enemy })));
  }
  return { path, events, volleys, shells, released };
}

/** The direction of each bullet, in whole degrees. An angle of 0 is straight left. */
export function fanAnglesDegrees(bullets: readonly Bullet[]): number[] {
  return bullets.map(({ velocityXPxPerSecond: x, velocityYPxPerSecond: y }) =>
    // Adding 0 turns -0 into 0.
    Math.round((Math.atan2(-y, -x) * 180) / Math.PI) + 0,
  );
}

export function runOf(state: GameState): Run {
  if (state.kind !== 'playing') throw new Error(`Expected a run in play, but the screen is ${state.kind}`);
  return state.run;
}

/** Repeats one input, and stops early if the run ends. */
export function playSteps(
  start: Run,
  input: Input,
  count: number,
): { state: GameState; events: GameEvent[] } {
  let state: GameState = { kind: 'playing', run: start };
  const events: GameEvent[] = [];
  for (let i = 0; i < count && state.kind === 'playing'; i++) {
    const result = step(state, input);
    state = result.state;
    events.push(...result.events);
  }
  return { state, events };
}

export function deepFreeze<T>(value: T): T {
  if (typeof value === 'object' && value !== null && !Object.isFrozen(value)) {
    Object.freeze(value);
    Object.values(value).forEach(deepFreeze);
  }
  return value;
}
