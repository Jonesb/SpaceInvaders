import { ENEMIES, TURRET, WEAPONS } from './config';
import { flightAt } from './flight';
import { velocityAtAngle } from './projectiles';
import { step } from './step';
import type { Bullet, Course, Enemy, FlightPathName, GameEvent, GameState, Input, Run, Shot } from './types';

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

/** A shot flying straight right, as its weapon fires it. */
export function shotWith(changes: Partial<Shot> = {}): Shot {
  const weapon = changes.weapon ?? 'pulse';
  const { speedPxPerSecond, rangePx } = WEAPONS[weapon];
  return {
    kind: 'shot',
    weapon,
    volleyId: 0,
    x: 600,
    y: 288,
    ...velocityAtAngle(0, speedPxPerSecond),
    rangeLeftPx: rangePx,
    hitEnemyIds: [],
    ...changes,
  };
}

export function bulletAt(x: number, y: number): Bullet {
  return { kind: 'bullet', x, y, velocityXPxPerSecond: 0, velocityYPxPerSecond: 0 };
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
