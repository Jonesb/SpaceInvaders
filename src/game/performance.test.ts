import { describe, expect, it } from 'vitest';
import { createPerformance, updatePerformance } from './performance';
import type { PerformanceUpdate, ShootingStep } from './performance';
import { bulletAt, shotWith } from './testHelpers';
import type { FormationMotion, Performance, Phase } from './types';

function waveWith(motion: FormationMotion): Phase {
  return {
    kind: 'wave',
    waveIndex: 0,
    formation: { motion, startingCount: 20, fireCooldownSeconds: 1, diveCooldownSeconds: 1 },
    waiting: [],
  };
}

const wave = waveWith({ kind: 'marching', direction: 1 });
const intermission: Phase = {
  kind: 'intermission',
  secondsLeft: 1,
  next: { kind: 'wave', waveIndex: 1 },
};

function shootingWith(changes: Partial<ShootingStep> = {}): ShootingStep {
  return {
    phase: wave,
    projectiles: [],
    firedVolleyId: undefined,
    hitVolleyIds: [],
    killCount: 0,
    ...changes,
  };
}

function wait(start: Performance, steps: number, phase = wave): Performance {
  let performance = start;
  for (let i = 0; i < steps; i++) {
    performance = updatePerformance(performance, shootingWith({ phase })).performance;
  }
  return performance;
}

describe('hit rate', () => {
  const dart = shotWith({ weapon: 'trident', volleyId: 4 });
  const start: Performance = { ...createPerformance(), hitRate: 0.5 };
  const { performance: fired } = updatePerformance(
    start,
    shootingWith({ firedVolleyId: 4, projectiles: [dart, dart, dart] }),
  );
  const settled = (hitVolleyCount: number, missedVolleyCount: number): Partial<PerformanceUpdate> => ({
    hitVolleyCount,
    missedVolleyCount,
  });

  it('waits while a volley is in flight', () => {
    expect(fired).toMatchObject({ hitRate: 0.5, openVolleyIds: [4] });
    const later = updatePerformance(fired, shootingWith({ projectiles: [dart] }));
    expect(later).toMatchObject({ performance: { hitRate: 0.5, openVolleyIds: [4] }, ...settled(0, 0) });
  });

  it('moves 10% of the way to 1 for a hit, once for a whole trident volley', () => {
    const first = updatePerformance(fired, shootingWith({ hitVolleyIds: [4, 4], projectiles: [dart] }));
    expect(first).toMatchObject({ performance: { hitRate: 0.55, openVolleyIds: [] }, ...settled(1, 0) });

    const second = updatePerformance(first.performance, shootingWith({ hitVolleyIds: [4] }));
    expect(second).toMatchObject({ performance: { hitRate: first.performance.hitRate }, ...settled(0, 0) });
    expect(updatePerformance(second.performance, shootingWith())).toMatchObject({
      performance: { hitRate: first.performance.hitRate },
      ...settled(0, 0),
    });
  });

  it('moves 10% of the way to 0 once the last dart is gone without a hit', () => {
    const missed = updatePerformance(fired, shootingWith({ projectiles: [bulletAt(1, 100)] }));
    expect(missed).toMatchObject({ performance: { hitRate: 0.45, openVolleyIds: [] }, ...settled(0, 1) });
  });

  it('counts a volley that hits in the step it was fired', () => {
    const update = updatePerformance(
      createPerformance(),
      shootingWith({ firedVolleyId: 0, hitVolleyIds: [0] }),
    );
    expect(update.performance.hitRate).toBeCloseTo(0.1);
    expect(update).toMatchObject(settled(1, 0));
  });

  it('ignores volleys fired or still open outside a wave', () => {
    const cleared = updatePerformance(
      fired,
      shootingWith({ phase: intermission, firedVolleyId: 5, projectiles: [dart] }),
    );
    expect(cleared).toMatchObject({ performance: { hitRate: 0.5, openVolleyIds: [] }, ...settled(0, 0) });
    expect(wait(cleared.performance, 1).hitRate).toBe(0.5);
  });
});

describe('kill speed', () => {
  const killAfter = (steps: number): number =>
    updatePerformance(wait(createPerformance(), steps - 1), shootingWith({ killCount: 1 })).performance
      .killSpeed;

  it.each([
    [6, 0.1],
    [18, 0.1],
    [54, 0.05],
    [90, 0],
    [600, 0],
  ])('for a kill after %i steps moves from 0 to %f', (steps, expected) => {
    expect(killAfter(steps)).toBeCloseTo(expected);
  });

  it('scores later kills in the same step as 0 s apart', () => {
    const slow = wait(createPerformance(), 200);
    const { killSpeed, secondsSinceKill } = updatePerformance(
      slow,
      shootingWith({ killCount: 3 }),
    ).performance;
    expect(killSpeed).toBeCloseTo(0.19);
    expect(secondsSinceKill).toBe(0);
  });

  it('holds its timer while a formation is arriving', () => {
    const started = wait(createPerformance(), 30);
    const arriving = waveWith({ kind: 'arriving', distanceLeftPx: 100 });
    expect(wait(started, 60, arriving).secondsSinceKill).toBe(started.secondsSinceKill);
  });

  it('clears its timer between waves and keeps the average', () => {
    const earlier: Performance = { ...createPerformance(), killSpeed: 0.6, secondsSinceKill: 1 };
    expect(wait(earlier, 1, intermission)).toMatchObject({ killSpeed: 0.6, secondsSinceKill: 0 });
  });
});
