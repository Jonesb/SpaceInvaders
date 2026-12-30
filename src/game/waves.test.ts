import { describe, expect, it } from 'vitest';
import { FIELD, FORMATION } from './config';
import { levelAt, waveAt } from './levels';
import { createRun } from './step';
import { flyerWith, inputWith, playSteps, runOf } from './testHelpers';
import type { EnemyKind, Run } from './types';
import { createWave } from './waves';
import type { Wave } from './waves';

const INTERMISSION_STEPS = 120;

function kindsIn(waveIndex: number): Set<EnemyKind> {
  return new Set(createWave(waveAt(0, waveIndex)).enemies.map((enemy) => enemy.kind));
}

function clearedWave(waveIndex: number): Run {
  const { formation } = createWave(waveAt(0, waveIndex));
  return { ...createRun(1), phase: { kind: 'wave', waveIndex, formation, waiting: [] } };
}

describe('wave data', () => {
  it('starts with 4 columns by 5 rows of drones', () => {
    const { enemies } = createWave(waveAt(0, 0));
    expect(enemies).toHaveLength(20);
    expect(new Set(enemies.map((enemy) => enemy.x)).size).toBe(4);
    expect(new Set(enemies.map((enemy) => enemy.y)).size).toBe(5);
    expect(kindsIn(0)).toEqual(new Set(['drone']));
  });

  it('introduces gunners, then divers, then uses all three', () => {
    expect(kindsIn(1)).toEqual(new Set(['drone', 'gunner']));
    expect(kindsIn(2)).toEqual(new Set(['drone', 'diver']));
    expect(kindsIn(3)).toEqual(new Set(['drone', 'gunner', 'diver']));
  });

  it('gives every wave unique ids and a place inside the play area', () => {
    levelAt(0).waves.forEach((_, waveIndex) => {
      const { enemies } = createWave(waveAt(0, waveIndex));
      expect(new Set(enemies.map((enemy) => enemy.id)).size).toBe(enemies.length);
      for (const { x, y } of enemies) {
        expect(x - (FORMATION.spawnXPx - FORMATION.arrivalXPx)).toBeLessThan(FIELD.widthPx - 32);
        expect(y).toBeGreaterThan(FIELD.playTopPx + FORMATION.edgeMarginPx);
        expect(y).toBeLessThan(FIELD.playBottomPx - FORMATION.edgeMarginPx);
      }
    });
  });
});

describe('a new wave', () => {
  const full: Wave = {
    rows: [
      ['drone', 'gunner', 'diver', 'drone'],
      ['drone', 'gunner', 'diver', 'drone'],
    ],
    flights: [],
    turretDelaysSeconds: [],
    fireIntervalSeconds: 1,
  };

  it('leaves gaps empty without changing the ids or places of the other ships', () => {
    const { enemies } = createWave(full);
    const gappy = createWave({
      ...full,
      rows: [
        ['gap', 'gunner', 'diver', 'drone'],
        ['drone', 'gap', 'gap', 'drone'],
      ],
    });
    expect(enemies.map(({ id }) => id)).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
    expect(gappy.enemies).toEqual(enemies.filter(({ id }) => ![0, 5, 6].includes(id)));
    expect(gappy.formation.startingCount).toBe(5);
  });

  it('lines up flying groups 56 px apart and turrets on the ground, with ids of their own', () => {
    const { enemies, waiting, formation } = createWave({
      ...full,
      flights: [
        { path: 'ribbon', isMirrored: true, kinds: ['drone', 'gunner'], delaySeconds: 2 },
        { path: 'hook', isMirrored: false, kinds: ['diver'], delaySeconds: 0 },
      ],
      turretDelaysSeconds: [3],
    });
    expect(formation.startingCount).toBe(enemies.length);
    expect(waiting).toMatchObject([
      { id: 8, kind: 'drone', course: { path: 'ribbon', isMirrored: true, distancePx: -380 } },
      { id: 9, kind: 'gunner', health: 2, course: { path: 'ribbon', distancePx: -436 } },
      { id: 10, kind: 'diver', course: { path: 'hook', isMirrored: false } },
      { id: 11, kind: 'turret', health: 3, x: 980 + 3 * 60, y: 512, course: { kind: 'ground' } },
    ]);
  });
});

describe('order of play', () => {
  it('starts wave 1 after a 2 s intermission', () => {
    const waiting = playSteps(createRun(1), inputWith(), INTERMISSION_STEPS - 1);
    expect(runOf(waiting.state).phase.kind).toBe('intermission');

    const started = playSteps(createRun(1), inputWith(), INTERMISSION_STEPS);
    expect(runOf(started.state).phase).toMatchObject({ kind: 'wave', waveIndex: 0 });
    expect(started.events).toEqual([{ kind: 'waveStarted', waveIndex: 0 }]);
  });

  it('follows a cleared wave with an intermission and the next wave', () => {
    const cleared = playSteps(clearedWave(0), inputWith(), 1);
    expect(runOf(cleared.state).phase).toMatchObject({ kind: 'intermission', secondsLeft: 2 });

    const next = playSteps(runOf(cleared.state), inputWith(), INTERMISSION_STEPS);
    expect(runOf(next.state).phase).toMatchObject({ kind: 'wave', waveIndex: 1 });
  });

  it('waits for groups that have not entered yet', () => {
    const run = clearedWave(0);
    if (run.phase.kind !== 'wave') throw new Error('Expected a wave');
    const waiting = [flyerWith({ path: 'loop', distancePx: -100 })];
    const { state } = playSteps({ ...run, phase: { ...run.phase, waiting } }, inputWith(), 60);
    expect(runOf(state)).toMatchObject({
      phase: { kind: 'wave', waveIndex: 0, waiting: [] },
      enemies: [{ course: { kind: 'flying' } }],
    });
  });

  it('follows the last wave with the boss', () => {
    const { state, events } = playSteps(
      clearedWave(levelAt(0).waves.length - 1),
      inputWith(),
      INTERMISSION_STEPS + 1,
    );
    expect(runOf(state).phase.kind).toBe('boss');
    expect(events).toEqual([{ kind: 'bossArrived' }]);
  });
});
