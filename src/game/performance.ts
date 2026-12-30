import { PICKUP } from './config';
import { isPlayerShot } from './projectiles';
import { countUp } from './timers';
import type { Performance, Phase, Projectile } from './types';

export function createPerformance(): Performance {
  return { hitRate: 0, killSpeed: 0, secondsSinceKill: 0, openVolleyIds: [] };
}

/** What happened in one step, after hits were resolved. */
export interface ShootingStep {
  readonly phase: Phase;
  /** What is still in flight. */
  readonly projectiles: readonly Projectile[];
  readonly firedVolleyId: number | undefined;
  readonly hitVolleyIds: readonly number[];
  readonly killCount: number;
}

export interface PerformanceUpdate {
  readonly performance: Performance;
  /** Volleys that were settled in this step. */
  readonly hitVolleyCount: number;
  readonly missedVolleyCount: number;
}

/** Judges the player's shooting during waves. Between waves there is nothing to hit. */
export function updatePerformance(
  performance: Performance,
  shooting: ShootingStep,
): PerformanceUpdate {
  const { phase } = shooting;
  if (phase.kind !== 'wave') {
    return {
      performance: { ...performance, secondsSinceKill: 0, openVolleyIds: [] },
      hitVolleyCount: 0,
      missedVolleyCount: 0,
    };
  }

  // Few enemies are in reach while a formation slides in, so that time doesn't count.
  const secondsSinceKill =
    phase.formation.motion.kind === 'arriving'
      ? performance.secondsSinceKill
      : countUp(performance.secondsSinceKill, PICKUP.slowKillSeconds);

  const { hitRate, openVolleyIds, hitVolleyCount, missedVolleyCount } = judgeVolleys(
    performance,
    shooting,
  );
  return {
    performance: {
      hitRate,
      openVolleyIds,
      ...judgeKills(performance.killSpeed, secondsSinceKill, shooting.killCount),
    },
    hitVolleyCount,
    missedVolleyCount,
  };
}

/** A volley scores once: a hit as soon as any part of it hits, or a miss when all of it is gone. */
function judgeVolleys(
  performance: Performance,
  { projectiles, firedVolleyId, hitVolleyIds }: ShootingStep,
): Pick<Performance, 'hitRate' | 'openVolleyIds'> & Omit<PerformanceUpdate, 'performance'> {
  const inFlight = new Set(
    projectiles.filter(isPlayerShot).map(({ volleyId }) => volleyId),
  );
  const candidates =
    firedVolleyId === undefined
      ? performance.openVolleyIds
      : [...performance.openVolleyIds, firedVolleyId];

  let { hitRate } = performance;
  let hitVolleyCount = 0;
  let missedVolleyCount = 0;
  const openVolleyIds: number[] = [];
  for (const volleyId of candidates) {
    if (hitVolleyIds.includes(volleyId)) {
      hitRate = moveAverage(hitRate, 1);
      hitVolleyCount += 1;
    } else if (inFlight.has(volleyId)) {
      openVolleyIds.push(volleyId);
    } else {
      hitRate = moveAverage(hitRate, 0);
      missedVolleyCount += 1;
    }
  }
  return { hitRate, openVolleyIds, hitVolleyCount, missedVolleyCount };
}

function judgeKills(
  startingKillSpeed: number,
  secondsSinceKill: number,
  killCount: number,
): Pick<Performance, 'killSpeed' | 'secondsSinceKill'> {
  let killSpeed = startingKillSpeed;
  for (let i = 0; i < killCount; i++) {
    killSpeed = moveAverage(killSpeed, killScore(i === 0 ? secondsSinceKill : 0));
  }
  return { killSpeed, secondsSinceKill: killCount > 0 ? 0 : secondsSinceKill };
}

function killScore(secondsSinceLastKill: number): number {
  const { slowKillSeconds, fastKillSeconds } = PICKUP;
  const score = (slowKillSeconds - secondsSinceLastKill) / (slowKillSeconds - fastKillSeconds);
  return Math.min(1, Math.max(0, score));
}

function moveAverage(average: number, result: number): number {
  return average + (result - average) * PICKUP.averageWeight;
}
