import { BONUS, STEP_SECONDS } from './config';
import { enemyCountAt, levelAt } from './levels';
import type { Run } from './types';

const STEPS_PER_SECOND = Math.round(1 / STEP_SECONDS);

/** The figures as they appear on screen, and the points that they earn. */
export interface LevelSummary {
  readonly seconds: number;
  readonly accuracyPercent: number;
  readonly destroyedCount: number;
  readonly enemyCount: number;
  readonly timeBonus: number;
  readonly accuracyBonus: number;
  readonly enemyBonus: number;
  readonly totalBonus: number;
}

/** Rounds the figures before it works out the points, so that what is on screen explains them. */
export function summariseLevel({ levelIndex, tally }: Run): LevelSummary {
  const seconds = Math.floor(tally.stepCount / STEPS_PER_SECOND);
  const judgedCount = tally.hitVolleyCount + tally.missedVolleyCount;
  const accuracyPercent =
    judgedCount === 0 ? 0 : Math.round((tally.hitVolleyCount / judgedCount) * 100);
  const { destroyedCount, releasedCount } = tally;
  const enemyCount = enemyCountAt(levelIndex) + releasedCount;

  const { fullTimeSeconds } = levelAt(levelIndex);
  const timeBonus = limited(
    BONUS.maxPoints - (seconds - fullTimeSeconds) * BONUS.pointsLostPerSecond,
  );
  const accuracyBonus = limited(accuracyPercent * BONUS.pointsPerAccuracyPercent);
  const enemyBonus = limited(
    BONUS.maxPoints - (enemyCount - destroyedCount) * BONUS.pointsLostPerMissedEnemy,
  );
  return {
    seconds,
    accuracyPercent,
    destroyedCount,
    enemyCount,
    timeBonus,
    accuracyBonus,
    enemyBonus,
    totalBonus: timeBonus + accuracyBonus + enemyBonus,
  };
}

function limited(points: number): number {
  return Math.min(BONUS.maxPoints, Math.max(0, points));
}
