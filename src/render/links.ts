import type { Enemy } from '../game/types';
import { PALETTE } from './palette';
import { poseFrame, warningBeat } from './poses';

/** The line starts just in front of the needle's snout. */
const NEEDLE_LINE_OFFSET_X_PX = -38;

/** Draws what lies under the ships. For now, these are the lines that warn of a charge. */
export function drawLinks(
  context: CanvasRenderingContext2D,
  enemies: readonly Enemy[],
  seconds: number,
): void {
  for (const { kind, act, x, y } of enemies) {
    if (kind !== 'needle' || act.step !== 'warning') continue;
    context.save();
    context.strokeStyle = warningBeat(poseFrame(seconds)) === 0 ? PALETTE.amberLight : PALETTE.bulletRing;
    context.lineWidth = 2;
    context.setLineDash([10, 8]);
    context.beginPath();
    context.moveTo(0, y);
    context.lineTo(x + NEEDLE_LINE_OFFSET_X_PX, y);
    context.stroke();
    context.restore();
  }
}
