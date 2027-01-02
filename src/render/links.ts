import { FIELD, SNIPER } from '../game/config';
import { wardenOf } from '../game/defenders';
import { arcOf } from '../game/heavies';
import type { Arc } from '../game/heavies';
import { chargeBandOf } from '../game/ram';
import { beamOf, lineOfFire } from '../game/shooters';
import type { Ray } from '../game/shooters';
import type { Boss, Enemy, Point } from '../game/types';
import { PALETTE } from './palette';
import { poseFrame, warningBeat } from './poses';
import { fillCircle, fillPolygon } from './shapes';

/** The line starts just in front of the needle's snout. */
const NEEDLE_LINE_OFFSET_X_PX = -38;

/** The thread of a snare holds it at the back of its body. */
const SNARE_THREAD_OFFSET_X_PX = 16;

/** Longer than any line across the field, so that its far end never shows. */
const LINE_LENGTH_PX = 1200;

/** The core of a warden, which its shields hang from. */
const WARDEN_CORE_OFFSET_X_PX = -8;
const SHIELD_RADIUS_PX = 27;
/** The tip of a mender's probe. */
const PROBE_OFFSET = { x: -27, y: 5 };

/**
 * Draws what lies under the ships: the lines that warn of an attack, the threads of snares, the
 * shields that wardens give, and the lines from menders to the ships that they repair.
 */
export function drawLinks(
  context: CanvasRenderingContext2D,
  enemies: readonly Enemy[],
  seconds: number,
): void {
  for (const enemy of enemies) {
    context.save();
    drawLinksOf(context, enemy, enemies, seconds);
    context.restore();
  }
}

/**
 * Shows where a ram is about to charge, under everything else. It is large, so its colour never
 * changes, for photosensitive players.
 */
export function drawChargeBand(context: CanvasRenderingContext2D, boss: Boss): void {
  const band = boss.kind === 'ram' ? chargeBandOf(boss) : undefined;
  if (band === undefined) return;
  const { from, to } = band;
  fillPolygon(context, [[from.x, from.y], [to.x, from.y], [to.x, to.y], [from.x, to.y]], PALETTE.planet);
  context.save();
  context.strokeStyle = PALETTE.bulletRing;
  context.lineWidth = 2;
  context.setLineDash([12, 9]);
  for (const y of [from.y, to.y]) strokeLine(context, { x: from.x, y }, { x: to.x, y });
  context.restore();
}

function drawLinksOf(
  context: CanvasRenderingContext2D,
  enemy: Enemy,
  enemies: readonly Enemy[],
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
  const warden = wardenOf(enemy, enemies);
  if (warden !== undefined) {
    context.strokeStyle = PALETTE.violet;
    context.lineWidth = 2;
    strokeLine(context, { x: warden.x + WARDEN_CORE_OFFSET_X_PX, y: warden.y }, { x, y });
    fillCircle(context, x, y, SHIELD_RADIUS_PX, PALETTE.plumLight);
    fillCircle(context, x, y, SHIELD_RADIUS_PX - 2, PALETTE.violetLine);
  }
  const patient = patientOf(enemy, enemies);
  if (patient !== undefined) {
    context.strokeStyle = PALETTE.plumLight;
    context.lineWidth = 3;
    context.setLineDash([6, 7]);
    context.lineDashOffset = poseFrame(seconds) * 4;
    strokeLine(
      context,
      { x: x + PROBE_OFFSET.x, y: y + PROBE_OFFSET.y },
      { x: patient.x + 10, y: patient.y },
    );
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

/** The ship that a mender is repairing now, if it is. */
function patientOf({ act, course }: Enemy, enemies: readonly Enemy[]): Enemy | undefined {
  if (act.step !== 'attacking' || course.kind !== 'holding' || course.extra.kind !== 'repair') {
    return undefined;
  }
  const { targetId } = course.extra;
  return enemies.find(({ id }) => id === targetId);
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

/** The beams and arcs that cost a life, which go on top of the ships. */
export function drawEnemyBeams(
  context: CanvasRenderingContext2D,
  enemies: readonly Enemy[],
  seconds: number,
): void {
  for (const enemy of enemies) {
    const arc = arcOf(enemy, enemies);
    if (arc !== undefined) drawArc(context, arc, poseFrame(seconds));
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

const ARC_SEGMENT_PX = 14;
const ARC_JITTER_PX = 6;

/** A bolt of lightning. Its corners jump about from pose to pose, but its ends and its colours don't. */
function drawArc(context: CanvasRenderingContext2D, { from, to }: Arc, frame: number): void {
  const lengthPx = Math.hypot(to.x - from.x, to.y - from.y);
  const segments = Math.max(3, Math.round(lengthPx / ARC_SEGMENT_PX));
  const corners = Array.from({ length: segments + 1 }, (_, i): Point => {
    const isEnd = i === 0 || i === segments;
    const jitterPx = isEnd ? 0 : Math.sin(i * 7.3 + frame * 2.1) * ARC_JITTER_PX;
    const share = i / segments;
    return { x: from.x + (to.x - from.x) * share + jitterPx, y: from.y + (to.y - from.y) * share };
  });
  context.save();
  context.lineJoin = 'round';
  for (const [lineWidthPx, colour] of [
    [8, PALETTE.outline],
    [4.5, PALETTE.bulletRing],
    [2, PALETTE.bulletCore],
  ] as const) {
    context.lineWidth = lineWidthPx;
    context.strokeStyle = colour;
    context.beginPath();
    context.moveTo(from.x, from.y);
    for (const { x, y } of corners.slice(1)) context.lineTo(x, y);
    context.stroke();
  }
  context.restore();
}
