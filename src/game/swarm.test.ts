import { describe, expect, it } from 'vitest';
import { NEEDLE, SOLO } from './config';
import { updateFormation } from './formation';
import { createRun } from './step';
import { enemyWith, follow, inputWith, playSteps, runOf, shotWith } from './testHelpers';
import type { Followed } from './testHelpers';
import type { Act, Enemy, Run } from './types';
import { createWave } from './waves';

const PLAYER_POSITION = { x: 140, y: 288 };
const LINING_STEPS = 114;
const WARNING_STEPS = 30;

function needleWith(changes: Partial<Enemy> = {}): Enemy {
  return enemyWith({
    kind: 'needle',
    x: SOLO.enterXPx,
    course: { kind: 'lining', chargesLeft: NEEDLE.chargeCount },
    ...changes,
  });
}

function stepsWith(path: readonly Enemy[], step: Act['step']): readonly Enemy[] {
  return path.filter(({ act }) => act.step === step);
}

function eventsIn({ events }: Followed): (readonly [stepIndex: number, kind: string])[] {
  return events.map(({ stepIndex, event }) => [stepIndex, event.kind] as const);
}

describe('a needle', () => {
  it('moves to x = 860 and to the height of the player, at no more than 190 px/s', () => {
    const { path } = follow(needleWith({ y: 100 }), LINING_STEPS - 1);
    expect(path.at(-1)).toMatchObject({ x: 860, y: 288 });
    path.slice(1).forEach(({ x, y }, i) => {
      const before = path[i] ?? { x, y };
      expect(Math.hypot(x - before.x, y - before.y)).toBeLessThanOrEqual(190 / 60 + 1e-9);
    });
  });

  it.each([
    [30, 68],
    [520, 476],
  ])('stays inside the heights of a formation when the player is at y = %i', (playerY, y) => {
    const { path } = follow(needleWith({ y: 280 }), LINING_STEPS, { x: 140, y: playerY });
    expect(path.at(-1)?.y).toBe(y);
  });

  it('warns after 1.9 s and charges 0.5 s later, and announces both', () => {
    const followed = follow(needleWith(), 200);
    expect(eventsIn(followed)).toEqual([
      [LINING_STEPS - 1, 'enemyWarning'],
      [LINING_STEPS + WARNING_STEPS - 1, 'enemyCharged'],
    ]);
    expect(stepsWith(followed.path, 'warning')).toHaveLength(WARNING_STEPS);
  });

  it('holds still while it warns, and keeps its height when the player moves away', () => {
    const lined = follow(needleWith(), LINING_STEPS).path.at(-1);
    if (lined === undefined) throw new Error('Expected the needle to be there');
    const { path } = follow(lined, 60, { x: 140, y: 100 });
    for (const { x, y } of stepsWith(path, 'warning')) expect({ x, y }).toEqual({ x: 860, y: 288 });
    const charging = stepsWith(path, 'attacking');
    expect(charging.length).toBeGreaterThan(10);
    for (const { y } of charging) expect(y).toBe(288);
  });

  it('charges left at 640 px/s', () => {
    const [first, second] = stepsWith(follow(needleWith(), 200).path, 'attacking').slice(1);
    expect((first?.x ?? 0) - (second?.x ?? 0)).toBeCloseTo(640 / 60);
  });

  it('comes back on the right at another height, and leaves after the third charge', () => {
    const { path, events, shots, seed } = follow(needleWith(), 1200);
    expect(events.filter(({ event }) => event.kind === 'enemyCharged')).toHaveLength(3);
    expect(path.length).toBeLessThan(1200);
    expect(path.at(-1)?.x).toBeLessThan(0);
    const returns = path.filter(({ x }, i) => x === SOLO.enterXPx && i > 0);
    expect(returns).toHaveLength(2);
    expect(new Set(returns.map(({ y }) => y)).size).toBe(2);
    for (const { y } of returns) {
      expect(y).toBeGreaterThanOrEqual(68);
      expect(y).toBeLessThanOrEqual(476);
    }
    expect(seed).not.toBe(1);
    // It never fires.
    expect(shots).toEqual([]);
  });
});

/** A wave with only one needle, which has already lined up with the player and is about to warn. */
function aboutToWarn(): Run {
  const { formation } = createWave({
    rows: [],
    flights: [],
    turretDelaysSeconds: [],
    solos: [],
    fireIntervalSeconds: 1,
  });
  return {
    ...createRun(1),
    enemies: [needleWith({ x: 860, act: { step: 'waiting', seconds: NEEDLE.liningSeconds - 1 / 60 } })],
    phase: { kind: 'wave', waveIndex: 0, formation, waiting: [] },
  };
}

describe('beating a needle', () => {
  /** The warning, and the time that the charge takes to cross the field. */
  const chargeSteps = WARNING_STEPS + 90;

  it('takes one step aside once the line shows', () => {
    const warned = runOf(playSteps(aboutToWarn(), inputWith(), 1).state);
    expect(warned.enemies).toMatchObject([{ act: { step: 'warning' } }]);
    const hit = playSteps(warned, inputWith(), chargeSteps);
    expect(hit.events.map(({ kind }) => kind)).toContain('playerLost');

    const aside = runOf(playSteps(warned, inputWith({ moveY: 1 }), 5).state);
    const missed = playSteps(aside, inputWith(), chargeSteps);
    expect(missed.events.map(({ kind }) => kind)).toEqual(['enemyCharged']);
  });

  it('works with one shot during the warning', () => {
    const run = aboutToWarn();
    const { state, events } = playSteps(
      { ...run, projectiles: [shotWith({ x: 600 })] },
      inputWith(),
      WARNING_STEPS,
    );
    expect(events.map(({ kind }) => kind)).toEqual(['enemyWarning', 'explosion']);
    expect(runOf(state).score).toBe(180);
  });
});

describe('ships that enter alone', () => {
  it('wait for their delay, and then start in the next step', () => {
    const { formation, enemies, waiting } = createWave({
      rows: [],
      flights: [],
      turretDelaysSeconds: [],
      solos: [{ kind: 'needle', delaySeconds: 2, yPx: 200 }],
      fireIntervalSeconds: 1,
    });
    let scene = {
      formation,
      enemies,
      waiting,
      player: PLAYER_POSITION,
      seed: 1,
      fireIntervalSeconds: 1,
      marchSpeedScale: 1,
    };
    const advance = (steps: number): void => {
      for (let i = 0; i < steps; i++) scene = { ...scene, ...updateFormation(scene) };
    };
    advance(119);
    expect(scene).toMatchObject({ enemies: [], waiting: [{ kind: 'needle', x: 1020 }] });
    advance(1);
    expect(scene).toMatchObject({ enemies: [{ kind: 'needle', act: { seconds: 0 } }], waiting: [] });
    advance(60);
    expect(scene.enemies[0]?.x).toBeLessThan(1020);
  });
});
