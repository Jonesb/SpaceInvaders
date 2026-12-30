import { PHANTOM, SOLO } from './config';
import { hold } from './courses';
import { aimedBullet } from './projectiles';
import { nextRandom } from './rng';
import type { EnemyScene, EnemyUpdate } from './solos';
import { hasCrossed, tickAct } from './timers';
import type { Act, Enemy, Point } from './types';

/** How clearly a phantom shows, up to 1. Its cycle rests while it is hidden. */
export function visibility({ step, seconds }: Act): number {
  const { hiddenVisibility, fadeInPerSecond, fadeOutPerSecond } = PHANTOM;
  switch (step) {
    case 'waiting':
      return Math.min(1, hiddenVisibility + seconds * fadeInPerSecond);
    case 'resting':
      return Math.max(hiddenVisibility, 1 - seconds * fadeOutPerSecond);
    case 'warning':
    case 'attacking':
      return 1;
  }
}

/** Shows itself, fires twice, and then moves on unseen. */
export function movePhantom(phantom: Enemy, { player, seed }: EnemyScene): EnemyUpdate {
  if (phantom.course.kind !== 'holding') throw new Error(`A phantom can't be ${phantom.course.kind}`);
  const speedPxPerSecond =
    phantom.act.step === 'resting' ? PHANTOM.hiddenSpeedPxPerSecond : PHANTOM.speedPxPerSecond;
  const moved = hold(phantom, phantom.course, speedPxPerSecond);
  if (moved.course.kind !== 'holding') return { enemy: moved, seed };

  const { course } = moved;
  const act = nextAct(phantom.act);
  const hasChanged = act.step !== phantom.act.step;
  const enemy = { ...moved, act };
  switch (act.step) {
    case 'attacking': {
      const isFiring =
        hasChanged || hasCrossed(PHANTOM.secondShotSeconds, phantom.act.seconds, act.seconds);
      const muzzle = { x: moved.x + PHANTOM.muzzleOffsetXPx, y: moved.y };
      return {
        enemy,
        bullets: isFiring ? [aimedBullet(muzzle, player, PHANTOM.bulletSpeedPxPerSecond)] : [],
        seed,
      };
    }
    case 'resting': {
      if (!hasChanged) return { enemy, seed };
      const { holdPoint, nextSeed } = chooseHoldPoint(seed);
      return { enemy: { ...enemy, course: { ...course, holdPoint } }, seed: nextSeed };
    }
    default: {
      if (!hasChanged) return { enemy, seed };
      // It attacks from wherever it got to, but not from too close to the edge.
      const holdPoint = { x: Math.min(moved.x, PHANTOM.holdXPx), y: moved.y };
      return { enemy: { ...enemy, course: { ...course, holdPoint } }, seed };
    }
  }
}

function nextAct(act: Act): Act {
  switch (act.step) {
    case 'waiting':
      return tickAct(act, PHANTOM.firstShotSeconds, 'attacking');
    case 'attacking':
      return tickAct(act, PHANTOM.attackSeconds, 'resting');
    default:
      return tickAct(act, PHANTOM.hiddenSeconds, 'waiting');
  }
}

function chooseHoldPoint(seed: number): { holdPoint: Point; nextSeed: number } {
  const across = nextRandom(seed);
  const down = nextRandom(across.nextSeed);
  const { minHiddenXPx, maxHiddenXPx } = PHANTOM;
  return {
    holdPoint: {
      x: minHiddenXPx + across.value * (maxHiddenXPx - minHiddenXPx),
      y: SOLO.minYPx + down.value * (SOLO.maxYPx - SOLO.minYPx),
    },
    nextSeed: down.nextSeed,
  };
}
