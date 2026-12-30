import { FIELD, SNIPER } from '../game/config';
import { beamOf, lineOfFire } from '../game/shooters';
import type { Ray } from '../game/shooters';
import type { Enemy, Point } from '../game/types';
import { PALETTE } from './palette';
import { poseFrame, warningBeat } from './poses';

/** The line starts just in front of the needle's snout. */
const NEEDLE_LINE_OFFSET_X_PX = -38;

/** The thread of a snare holds it at the back of its body. */
const SNARE_THREAD_OFFSET_X_PX = 16;

/** Longer than any line across the field, so that its far end never shows. */
const LINE_LENGTH_PX = 1200;

/** Draws what lies under the ships: the lines that warn of an attack, and the threads of snares. */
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
  enemy: Enemy,
  seconds: number,
): void {
  const { kind, act, x, y } = enemy;
  const warningColour =
    warningBeat(poseFrame(seconds)) === 0 ? PALETTE.amberLight : PALETTE.bulletRing;
  if (kind === 'needle' && act.step === 'warning') {
    context.strokeStyle = warningColour;
    context.lineWidth = 2;
    context.setLineDash([10, 8]);
    strokeLine(context, { x: 0, y }, { x: x + NEEDLE_LINE_OFFSET_X_PX, y });
  }
  const line = lineOfFire(enemy);
  if (line !== undefined && act.step === 'waiting' && x < SNIPER.aimXPx) {
    context.strokeStyle = PALETTE.plumLight;
    context.lineWidth = 1.2;
    strokeRay(context, line);
  }
  if (line !== undefined && act.step === 'warning') {
    context.strokeStyle = warningColour;
    context.lineWidth = 2.5;
    strokeRay(context, line);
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

function strokeRay(context: CanvasRenderingContext2D, { x, y, angleRadians }: Ray): void {
  strokeLine(
    context,
    { x, y },
    {
      x: x + Math.cos(angleRadians) * LINE_LENGTH_PX,
      y: y + Math.sin(angleRadians) * LINE_LENGTH_PX,
    },
  );
}

/** The beams that cost a life, which go on top of the ships. */
export function drawEnemyBeams(context: CanvasRenderingContext2D, enemies: readonly Enemy[]): void {
  for (const enemy of enemies) {
    const beam = beamOf(enemy);
    if (beam === undefined) continue;
    context.save();
    for (const [lineWidthPx, colour] of [
      [16, PALETTE.outline],
      [12, PALETTE.bulletRing],
      [5, PALETTE.bulletCore],
    ] as const) {
      context.lineWidth = lineWidthPx;
      context.strokeStyle = colour;
      strokeRay(context, beam);
    }
    context.restore();
  }
}
