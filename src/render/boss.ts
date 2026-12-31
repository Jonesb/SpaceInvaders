import type { Boss, BossKind } from '../game/types';
import { drawCarrier } from './carrier';
import { drawCoil } from './coil';
import { poseFrame } from './poses';
import { drawQueen } from './queen';
import { drawRam } from './ram';
import { drawReaper } from './reaper';
import { drawStinger } from './stinger';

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
  switch (boss.kind) {
    case 'carrier':
      drawCarrier(context, boss, coreGlow, seconds);
      return;
    case 'queen':
      drawQueen(context, boss, poseFrame(seconds), { coreGlow, seconds });
      return;
    case 'stinger':
      drawStinger(context, boss, poseFrame(seconds), { coreGlow, seconds });
      return;
    case 'ram':
      drawRam(context, boss, poseFrame(seconds), { coreGlow, seconds });
      return;
    case 'reaper':
      drawReaper(context, boss, poseFrame(seconds), { coreGlow, seconds });
      return;
    case 'coil':
      drawCoil(context, boss, poseFrame(seconds), { coreGlow, seconds });
      return;
  }
}
