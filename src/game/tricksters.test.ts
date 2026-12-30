import { describe, expect, it } from 'vitest';
import { hitEnemies, isPlayerHit } from './collisions';
import { WEAPON_ORDER } from './config';
import { defenceOf } from './defenders';
import { createPlayer } from './player';
import { createRun } from './step';
import { enemyWith, follow, inputWith, playSteps, runOf, shotWith } from './testHelpers';
import { visibility } from './tricksters';
import type { Act, Beam, Enemy, Projectile, Run } from './types';
import { createWave } from './waves';

const VISIBLE: Act = { step: 'attacking', seconds: 0.5 };
const HIDDEN: Act = { step: 'resting', seconds: 1 };
const AIM_STEPS = 36;
const ATTACK_STEPS = 66;
const HIDDEN_STEPS = 114;
const CYCLE_STEPS = AIM_STEPS + ATTACK_STEPS + HIDDEN_STEPS;

function phantomWith(changes: Partial<Enemy> = {}): Enemy {
  return enemyWith({
    kind: 'phantom',
    x: 800,
    y: 200,
    course: {
      kind: 'holding',
      holdPoint: { x: 800, y: 200 },
      stayedSeconds: 0,
      extra: { kind: 'none' },
    },
    ...changes,
  });
}

/** A wave with only one phantom. */
function waveWith(phantom: Enemy, projectiles: readonly Projectile[] = []): Run {
  const { formation } = createWave({
    rows: [],
    flights: [],
    turretDelaysSeconds: [],
    solos: [],
    fireIntervalSeconds: 1,
  });
  return {
    ...createRun(1),
    enemies: [phantom],
    projectiles,
    phase: { kind: 'wave', waveIndex: 0, formation, waiting: [] },
  };
}

describe('the cycle of a phantom', () => {
  it('shows it for 1.7 s, hides it for 1.9 s and starts again', () => {
    const steps = follow(phantomWith(), CYCLE_STEPS + 10).path.map(({ act }) => act.step);
    expect(steps.indexOf('attacking')).toBe(AIM_STEPS - 1);
    expect(steps.indexOf('resting')).toBe(AIM_STEPS + ATTACK_STEPS - 1);
    expect(steps.indexOf('waiting', AIM_STEPS + ATTACK_STEPS)).toBe(CYCLE_STEPS - 1);
  });

  it('fires two bullets at the player, 0.6 and 0.9 s after it appears', () => {
    const player = { x: 140, y: 400 };
    const { shots } = follow(phantomWith(), CYCLE_STEPS, player);
    expect(shots.map(({ stepIndex }) => stepIndex)).toEqual([AIM_STEPS - 1, AIM_STEPS + 17]);
    for (const { bullet } of shots) {
      const { x, y, velocityXPxPerSecond, velocityYPxPerSecond } = bullet;
      expect({ x, y }).toEqual({ x: 782, y: 200 });
      expect(Math.hypot(velocityXPxPerSecond, velocityYPxPerSecond)).toBeCloseTo(200);
      expect(velocityYPxPerSecond / velocityXPxPerSecond).toBeCloseTo((400 - 200) / (140 - 782));
    }
  });

  it('never fires while it is hidden', () => {
    const { path, shots } = follow(phantomWith(), 24 * 60 - 1);
    expect(shots.length).toBeGreaterThan(10);
    for (const { stepIndex } of shots) {
      const phantom = path[stepIndex];
      expect(phantom && visibility(phantom.act)).toBe(1);
      expect(phantom && defenceOf(phantom)).toBe('open');
    }
  });

  it('comes in at 180 px/s, and moves to another place at 170 px/s while it is hidden', () => {
    const { path } = follow(phantomWith({ x: 1020 }), 60);
    expect(path.at(-1)?.x).toBeCloseTo(840);

    const places = Array.from({ length: 20 }, (_, seed) => {
      const moves = follow(phantomWith(), CYCLE_STEPS, undefined, seed).path;
      moves.slice(1).forEach(({ x, y }, i) => {
        const before = moves[i] ?? { x: NaN, y: NaN };
        expect(Math.hypot(x - before.x, y - before.y)).toBeLessThanOrEqual(170 / 60 + 1e-9);
      });
      return moves.at(-1);
    });
    expect(new Set(places.map((place) => place?.y)).size).toBe(20);
    for (const place of places) {
      expect(place?.x).toBeGreaterThanOrEqual(640);
      expect(place?.x).toBeLessThanOrEqual(860);
      expect(place?.y).toBeGreaterThanOrEqual(68);
      expect(place?.y).toBeLessThanOrEqual(476);
    }
  });

  it('attacks from the place where it appears, no farther right than x = 800', () => {
    for (let seed = 0; seed < 20; seed++) {
      const { path } = follow(phantomWith(), CYCLE_STEPS + AIM_STEPS, undefined, seed);
      const [appeared, firing] = [path[CYCLE_STEPS - 1], path.at(-1)];
      expect(firing?.y).toBe(appeared?.y);
      expect(firing?.x).toBeCloseTo(Math.min(800, appeared?.x ?? NaN));
    }
  });

  it('ends after 24 s, when it leaves in plain sight', () => {
    // It would be hidden at that moment.
    const start = phantomWith({ act: { step: 'resting', seconds: 0 } });
    const { path } = follow(start, 24 * 60 + 200);
    const leaving = path.filter(({ course }) => course.kind === 'leaving');
    expect(leaving.length).toBeGreaterThan(20);
    expect(path.length).toBeLessThan(24 * 60 + 100);
    expect(leaving.slice(10).map(defenceOf)).toEqual(leaving.slice(10).map(() => 'open'));
  });
});

describe('a hidden phantom', () => {
  it('fades away in 0.35 s, and nothing can hit it once it is fainter than 60%', () => {
    const at = (step: Act['step'], seconds: number): [number, string] => {
      const phantom = phantomWith({ act: { step, seconds } });
      return [Number(visibility(phantom.act).toFixed(2)), defenceOf(phantom)];
    };
    expect(at('resting', 0)).toEqual([1, 'open']);
    expect(at('resting', 0.15)).toEqual([0.63, 'open']);
    expect(at('resting', 0.17)).toEqual([0.57, 'hidden']);
    expect(at('resting', 0.35)).toEqual([0.13, 'hidden']);
    expect(at('resting', 1.8)).toEqual([0.13, 'hidden']);
    expect(at('waiting', 0)).toEqual([0.13, 'hidden']);
    expect(at('waiting', 0.1)).toEqual([0.63, 'open']);
    expect(at('waiting', 0.2)).toEqual([1, 'open']);
  });

  it.each(WEAPON_ORDER)('lets %s pass through, which hits it when it is visible', (weapon) => {
    const shot = shotWith({ weapon, x: 800, y: 200 });
    const passed = hitEnemies([phantomWith({ act: HIDDEN })], [shot]);
    expect(passed).toMatchObject({ enemies: [{ health: 2 }], hitVolleyIds: [], events: [] });
    expect(passed.projectiles).toEqual([shot]);
    expect(hitEnemies([phantomWith({ act: VISIBLE })], [shot]).hitVolleyIds).toEqual([0]);
  });

  it('is safe from the beam and from the splash of Burst', () => {
    const beam: Beam = { kind: 'beam', volleyId: 0, x: 800, y: 200, hitEnemyIds: [] };
    expect(hitEnemies([phantomWith({ act: HIDDEN })], [beam])).toMatchObject({
      enemies: [{ health: 2 }],
      projectiles: [{ hitEnemyIds: [] }],
      events: [],
    });
    const neighbour = enemyWith({ id: 1, x: 780, y: 240 });
    const shell = shotWith({ weapon: 'burst', x: 780, y: 240 });
    const splashed = hitEnemies([phantomWith({ act: HIDDEN }), neighbour], [shell]);
    expect(splashed.enemies).toMatchObject([{ kind: 'phantom', health: 2 }]);
  });

  it('costs no life to touch, unlike a visible one', () => {
    const player = createPlayer();
    const touching = (act: Act): Enemy => phantomWith({ x: player.x, y: player.y, act });
    expect(isPlayerHit(player, [touching(HIDDEN)], [])).toBe(false);
    expect(isPlayerHit(player, [touching(VISIBLE)], [])).toBe(true);
  });

  it('does not attract a seeker', () => {
    const seeker = shotWith({ weapon: 'seeker', x: 400, y: 288 });
    const heightAfter = (act: Act): number | undefined =>
      runOf(playSteps(waveWith(phantomWith({ act }), [seeker]), inputWith(), 20).state).projectiles.find(
        ({ kind }) => kind === 'shot',
      )?.y;
    expect(heightAfter({ step: 'attacking', seconds: 0 })).toBeLessThan(288);
    expect(heightAfter(HIDDEN)).toBe(288);
  });
});

describe('beating a phantom', () => {
  it('works from the height at which it returns, where it stays until it fades again', () => {
    const before = waveWith(phantomWith({ act: { step: 'resting', seconds: 1.8 } }));
    const returned = runOf(playSteps(before, inputWith(), 20).state);
    const [phantom] = returned.enemies;
    if (phantom === undefined) throw new Error('Expected the phantom to be there');
    expect(defenceOf(phantom)).toBe('open');
    const level: Run = { ...returned, player: { ...returned.player, y: phantom.y } };
    // Long enough for two shots to arrive, and then no more.
    const { state } = playSteps(level, inputWith({ fire: true }), 75);
    expect(runOf(state)).toMatchObject({ enemies: [], score: 250 });
  });
});
