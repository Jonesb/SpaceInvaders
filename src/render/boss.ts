import type { Boss, BossKind } from '../game/types';
import { drawCarrier } from './carrier';

/** As it appears on screen. */
export function bossName(kind: BossKind): string {
  return kind.toUpperCase();
}

/** Draws a boss around its centre. `coreGlow` runs from 0 to 1. */
export function drawBoss(
  context: CanvasRenderingContext2D,
  boss: Boss,
  coreGlow: number,
  seconds: number,
): void {
  drawCarrier(context, boss, coreGlow, seconds);
}
