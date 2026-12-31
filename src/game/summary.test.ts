import { describe, expect, it } from 'vitest';
import { enemyCountAt } from './levels';
import { createRun } from './step';
import { summariseLevel } from './summary';
import type { LevelSummary } from './summary';
import type { LevelTally } from './types';

const STEPS_PER_SECOND = 60;

function summaryOf(changes: Partial<LevelTally>, levelIndex = 0): LevelSummary {
  const run = createRun(1, levelIndex);
  return summariseLevel({ ...run, tally: { ...run.tally, ...changes } });
}

describe('the time bonus', () => {
  it.each([
    [0, 3000],
    [75, 3000],
    [76, 2950],
    [90, 2250],
    [134, 50],
    [135, 0],
    [400, 0],
  ])('for %i s is %i', (seconds, timeBonus) => {
    expect(summaryOf({ stepCount: seconds * STEPS_PER_SECOND })).toMatchObject({ seconds, timeBonus });
  });

  it.each([
    [1, 75],
    [2, 85],
    [3, 100],
    [4, 80],
    [5, 110],
  ])('is full in level %i up to %i s, and then falls', (levelNumber, fullTimeSeconds) => {
    const bonuses = [0, 1, 60].map(
      (lateSeconds) =>
        summaryOf({ stepCount: (fullTimeSeconds + lateSeconds) * STEPS_PER_SECOND }, levelNumber - 1).timeBonus,
    );
    expect(bonuses).toEqual([3000, 2950, 0]);
  });

  it('rounds the time down to whole seconds first', () => {
    const stepCount = 91 * STEPS_PER_SECOND - 1;
    expect(summaryOf({ stepCount })).toMatchObject({ seconds: 90, timeBonus: 2250 });
  });
});

describe('the accuracy bonus', () => {
  it.each([
    [0, 10, 0, 0],
    [1, 1, 50, 1500],
    [10, 0, 100, 3000],
    [2, 1, 67, 2010],
    [1, 2, 33, 990],
  ])('for %i hits and %i misses is for %i%%, or %i', (hits, misses, accuracyPercent, accuracyBonus) => {
    expect(summaryOf({ hitVolleyCount: hits, missedVolleyCount: misses })).toMatchObject({
      accuracyPercent,
      accuracyBonus,
    });
  });

  it('is nothing if no shot was judged', () => {
    expect(summaryOf({})).toMatchObject({ accuracyPercent: 0, accuracyBonus: 0 });
  });
});

describe('the bonus for enemies destroyed', () => {
  const enemyCount = enemyCountAt(0);

  it.each([
    [0, 3000],
    [1, 2500],
    [2, 2000],
    [5, 500],
    [6, 0],
    [20, 0],
  ])('with %i missed is %i', (missedCount, enemyBonus) => {
    const destroyedCount = enemyCount - missedCount;
    expect(summaryOf({ destroyedCount })).toMatchObject({ destroyedCount, enemyCount, enemyBonus });
  });
});

describe('enemies that others let out', () => {
  const enemyCount = enemyCountAt(0) + 3;

  it('count towards the total, so that one that gets away costs 500', () => {
    const summary = summaryOf({ releasedCount: 3, destroyedCount: enemyCount - 1 });
    expect(summary).toMatchObject({ enemyCount, enemyBonus: 2500 });
  });

  it('leave the full bonus in reach', () => {
    const summary = summaryOf({ releasedCount: 3, destroyedCount: enemyCount });
    expect(summary.enemyBonus).toBe(3000);
  });
});

it('adds the three bonuses up', () => {
  const summary = summaryOf({
    stepCount: 90 * STEPS_PER_SECOND,
    hitVolleyCount: 1,
    missedVolleyCount: 1,
    destroyedCount: enemyCountAt(0) - 1,
  });
  expect(summary.totalBonus).toBe(2250 + 1500 + 2500);
});
