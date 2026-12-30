import { FIELD } from '../game/config';
import type { Enemy, Point } from '../game/types';
import { PALETTE } from './palette';
import { poseFrame, warningBeat } from './poses';

/** The line starts just in front of the needle's snout. */
const NEEDLE_LINE_OFFSET_X_PX = -38;

/** The thread of a snare holds it at the back of its body. */
const SNARE_THREAD_OFFSET_X_PX = 16;

/** Draws what lies under the ships: the lines that warn of a charge, and the threads of snares. */
export function drawLinks(
  context: CanvasRenderingContext2D,
  enemies: readonly Enemy[],
  seconds: number,
): void {
  for (const enemy of enemies) {
    context.save();
    drawLinksOf(context, enemy, seconds);
    context.restore();
  }
}

function drawLinksOf(
  context: CanvasRenderingContext2D,
  { kind, act, x, y }: Enemy,
  seconds: number,
): void {
  if (kind === 'needle' && act.step === 'warning') {
    context.strokeStyle = warningBeat(poseFrame(seconds)) === 0 ? PALETTE.amberLight : PALETTE.bulletRing;
    context.lineWidth = 2;
    context.setLineDash([10, 8]);
    strokeLine(context, { x: 0, y }, { x: x + NEEDLE_LINE_OFFSET_X_PX, y });
  }
  if (kind === 'snare') {
    const threadX = x + SNARE_THREAD_OFFSET_X_PX;
    context.strokeStyle = PALETTE.violetLight;
    context.lineWidth = 1.5;
    strokeLine(context, { x: threadX, y: FIELD.playTopPx }, { x: threadX, y });
  }
}

function strokeLine(context: CanvasRenderingContext2D, from: Point, to: Point): void {
  context.beginPath();
  context.moveTo(from.x, from.y);
  context.lineTo(to.x, to.y);
  context.stroke();
}
