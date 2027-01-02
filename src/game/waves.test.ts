import { describe, expect, it } from 'vitest';
import { levelAt, waveAt } from './levels';
import { createRun } from './step';
import { flyerWith, inputWith, playSteps, runOf } from './testHelpers';
import type { Run } from './types';
import { createWave } from './waves';
import type { Wave } from './waves';

const INTERMISSION_STEPS = 120;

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
    expect(new Set(enemies.map((enemy) => enemy.kind))).toEqual(new Set(['drone']));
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
    solos: [],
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

  it('lines up flying groups 56 px apart, turrets on the ground and ships that enter alone, with ids of their own', () => {
    const { enemies, waiting, formation, nextEnemyId } = createWave({
      ...full,
      flights: [
        { path: 'ribbon', isMirrored: true, kinds: ['drone', 'gunner'], delaySeconds: 2 },
        { path: 'hook', isMirrored: false, kinds: ['diver'], delaySeconds: 0 },
      ],
      turretDelaysSeconds: [3],
      solos: [{ kind: 'needle', delaySeconds: 4, yPx: 200 }],
    });
    expect(formation.startingCount).toBe(enemies.length);
    expect(nextEnemyId).toBe(13);
    expect(waiting).toMatchObject([
      { id: 8, kind: 'drone', course: { path: 'ribbon', isMirrored: true, distancePx: -380 } },
      { id: 9, kind: 'gunner', health: 2, course: { path: 'ribbon', distancePx: -436 } },
      { id: 10, kind: 'diver', course: { path: 'hook', isMirrored: false } },
      { id: 11, kind: 'turret', health: 3, x: 980 + 3 * 60, y: 512, course: { kind: 'ground' } },
      { id: 12, kind: 'needle', health: 1, x: 1020, y: 200, act: { step: 'waiting', seconds: -4 } },
    ]);
  });
});

describe('a mite in the solos of a wave', () => {
  it('stands for a cloud of eight, one behind the other, each with an id and a place of its own', () => {
    const { waiting, nextEnemyId } = createWave({
      rows: [],
      flights: [],
      turretDelaysSeconds: [],
      solos: [
        { kind: 'mite', delaySeconds: 2, yPx: 240 },
        { kind: 'skipper', delaySeconds: 1, yPx: 300 },
      ],
      fireIntervalSeconds: 1,
    });
    expect(waiting.slice(0, 8)).toEqual(
      Array.from({ length: 8 }, (_, slot) => ({
        id: slot,
        kind: 'mite',
        x: 1020 + slot * 16,
        y: 240,
        row: 0,
        health: 1,
        course: { kind: 'circling', slot, cloudYPx: 240 },
        act: { step: 'waiting', seconds: -2 },
      })),
    );
    expect(waiting.slice(8)).toMatchObject([{ id: 8, kind: 'skipper', x: 1020, y: 300 }]);
    expect(nextEnemyId).toBe(9);
  });
});

it('a chain and twins in the solos of a wave know each other by the ids that they get', () => {
  const { waiting, nextEnemyId } = createWave({
    rows: [['drone', 'drone', 'drone', 'drone']],
    flights: [{ path: 'loop', isMirrored: false, kinds: ['drone', 'drone'], delaySeconds: 0 }],
    turretDelaysSeconds: [1],
    solos: [
      { kind: 'chain', delaySeconds: 5, yPx: 200 },
      { kind: 'twin', delaySeconds: 4, yPx: 272 },
    ],
    fireIntervalSeconds: 1,
  });
  const [chain, twins] = [waiting.slice(3, 11), waiting.slice(11)];
  expect(chain.map(({ id, x }) => [id, x])).toEqual(
    Array.from({ length: 8 }, (_, slot) => [7 + slot, 1020 + slot * 26]),
  );
  expect(chain[0]).toMatchObject({ kind: 'chain', y: 200, course: { leaderId: undefined } });
  expect(chain[7]).toMatchObject({ course: { leaderId: 13 }, act: { seconds: -5 } });
  expect(twins).toMatchObject([
    { id: 15, kind: 'twin', x: 1020, y: 206, row: 0, course: { kind: 'paired', partnerId: 16 } },
    { id: 16, kind: 'twin', x: 1020, y: 338, row: 1, course: { kind: 'paired', partnerId: 15 } },
  ]);
  expect(nextEnemyId).toBe(17);
});

it('a snare in the solos of a wave starts out of sight above the place where it will hang', () => {
  const { waiting } = createWave({
    rows: [],
    flights: [],
    turretDelaysSeconds: [],
    solos: [{ kind: 'snare', delaySeconds: 4, yPx: 200 }],
    fireIntervalSeconds: 1,
  });
  expect(waiting).toMatchObject([
    { kind: 'snare', x: 780, y: -2, health: 2, course: { holdPoint: { x: 780, y: 200 } } },
  ]);
});

describe('order of play', () => {
  it('starts wave 1 after a 2 s intermission', () => {
    const waiting = playSteps(createRun(1), inputWith(), INTERMISSION_STEPS - 1);
    expect(runOf(waiting.state).phase.kind).toBe('intermission');

    const started = playSteps(createRun(1), inputWith(), INTERMISSION_STEPS);
    expect(runOf(started.state).nextEnemyId).toBe(createWave(waveAt(0, 0)).nextEnemyId);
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
