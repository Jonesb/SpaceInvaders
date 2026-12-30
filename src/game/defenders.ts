import { BULWARK, PHANTOM } from './config';
import { aimedBullet } from './projectiles';
import type { EnemyScene, EnemyUpdate } from './solos';
import { hasCrossed, tickAct } from './timers';
import { visibility } from './tricksters';
import type { Act, Enemy } from './types';

/** What happens to a shot that reaches an enemy: it does damage, stops without any, or flies through. */
export type Defence = 'open' | 'blocks' | 'hidden';

export function defenceOf({ kind, act }: Enemy): Defence {
  if (kind === 'bulwark' && openness(act) <= 0.5) return 'blocks';
  if (kind === 'phantom' && visibility(act) < PHANTOM.solidVisibility) return 'hidden';
  return 'open';
}

/** How far the plate of a bulwark is open, from 0 (shut) to 1. Its cycle rests while it closes. */
export function openness({ step, seconds }: Act): number {
  switch (step) {
    case 'attacking':
      return Math.min(1, seconds / BULWARK.openingSeconds);
    case 'resting':
      return Math.max(0, 1 - seconds / BULWARK.closingSeconds);
    case 'waiting':
    case 'warning':
      return 0;
  }
}

/** Marches with the formation, which moves it. It opens its plate to fire, and then shuts it. */
export function fireBulwark(bulwark: Enemy, { player, seed }: EnemyScene): EnemyUpdate {
  const act = nextAct(bulwark.act);
  const enemy = { ...bulwark, act };
  if (act.step !== 'attacking' || bulwark.act.step !== 'attacking') return { enemy, seed };
  const muzzle = { x: bulwark.x + BULWARK.muzzleOffsetXPx, y: bulwark.y };
  return {
    enemy,
    bullets: BULWARK.shotSeconds
      .filter((shotSeconds) => hasCrossed(shotSeconds, bulwark.act.seconds, act.seconds))
      .map(() => aimedBullet(muzzle, player, BULWARK.bulletSpeedPxPerSecond)),
    seed,
  };
}

function nextAct(act: Act): Act {
  switch (act.step) {
    case 'waiting':
      return tickAct(act, BULWARK.shutSeconds, 'attacking');
    case 'attacking':
      return tickAct(act, BULWARK.openSeconds, 'resting');
    default:
      return tickAct(act, BULWARK.closingSeconds, 'waiting');
  }
}
