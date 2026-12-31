import { BEAM, BOSSES, FIELD } from '../game/config';
import { levelAt, LEVELS } from '../game/levels';
import type { Run } from '../game/types';
import { drawWeaponSlots } from './arsenal';
import { bossName } from './boss';
import { PALETTE } from './palette';
import { drawAt, drawText, fillPolygon } from './shapes';
import { drawPlayerShip } from './ships';

const MIDDLE_Y = FIELD.playTopPx / 2;
const MAX_LIFE_ICONS = 3;
const METER_SEGMENTS = 10;

export function drawHud(context: CanvasRenderingContext2D, run: Run): void {
  fillPolygon(
    context,
    [[0, 0], [FIELD.widthPx, 0], [FIELD.widthPx, FIELD.playTopPx], [0, FIELD.playTopPx]],
    PALETTE.outline,
  );
  context.fillStyle = PALETTE.violet;
  context.fillRect(0, FIELD.playTopPx - 2, FIELD.widthPx, 2);
  drawTrim(context);

  drawLabel(context, 'SCORE', 16);
  drawText(context, String(run.score).padStart(6, '0'), 74, MIDDLE_Y, { sizePx: 20 });

  drawLabel(context, 'LIVES', 172);
  drawLives(context, run.lives);

  drawText(context, `LEVEL ${run.levelIndex + 1}/${LEVELS.length}`, 336, MIDDLE_Y - 8, {
    sizePx: 11,
    colour: PALETTE.mutedText,
  });
  drawText(context, waveLabel(run), 336, MIDDLE_Y + 7, { sizePx: 13, colour: PALETTE.cyan });

  const charge = run.player.chargedSeconds / BEAM.chargeSeconds;
  drawLabel(context, charge >= 1 ? 'RELEASE' : 'CHARGE', 436);
  drawMeter(context, 500, 64, charge, charge >= 1 ? PALETTE.hullLight : PALETTE.cyan);

  drawWeaponSlots(context, run.arsenal);

  if (run.phase.kind === 'boss') {
    context.fillStyle = PALETTE.violetShade;
    context.fillRect(762, 13, 2, FIELD.playTopPx - 26);
    const { kind, health } = run.phase.boss;
    drawLabel(context, bossName(kind), 776);
    drawMeter(context, 840, 100, health / BOSSES[kind].health, PALETTE.coral);
  }
}

export function drawDefenceLine(context: CanvasRenderingContext2D): void {
  const x = FIELD.defenceLineXPx;
  context.save();
  context.strokeStyle = PALETTE.coral;
  context.lineWidth = 2;
  context.setLineDash([10, 8]);
  context.beginPath();
  context.moveTo(x, FIELD.playTopPx);
  context.lineTo(x, FIELD.playBottomPx);
  context.stroke();
  context.translate(x - 12, FIELD.playBottomPx - 10);
  context.rotate(-Math.PI / 2);
  drawText(context, 'DEFENCE LINE', 0, 0, { sizePx: 11, colour: PALETTE.coralLight });
  context.restore();
}

/** Stays inside the bar, because bullets can reach the area below it. */
function drawTrim(context: CanvasRenderingContext2D): void {
  const bottom = FIELD.playTopPx;
  for (const [edgeX, inward] of [[0, 1], [FIELD.widthPx, -1]] as const) {
    fillPolygon(context, [[edgeX, 0], [edgeX + inward * 26, 0], [edgeX, 9]], PALETTE.violetShade);
    fillPolygon(
      context,
      [[edgeX, bottom - 2], [edgeX, bottom - 10], [edgeX + inward * 60, bottom - 2]],
      PALETTE.violetShade,
    );
    context.fillStyle = PALETTE.cyan;
    context.fillRect(inward === 1 ? 0 : FIELD.widthPx - 60, bottom - 2, 60, 2);
  }
  context.fillStyle = PALETTE.violetShade;
  for (const x of [162, 322, 422]) context.fillRect(x, 13, 2, bottom - 26);
}

function waveLabel(run: Run): string {
  const next = run.phase.kind === 'intermission' ? run.phase.next : run.phase;
  return next.kind === 'boss' ? 'BOSS' : `WAVE ${next.waveIndex + 1}/${levelAt(run.levelIndex).waves.length}`;
}

function drawLives(context: CanvasRenderingContext2D, lives: number): void {
  for (let i = 0; i < Math.min(lives, MAX_LIFE_ICONS); i++) {
    drawAt(
      context,
      236 + i * 32,
      MIDDLE_Y,
      () => {
        drawPlayerShip(context, 0);
      },
      0.45,
    );
  }
}

function drawLabel(context: CanvasRenderingContext2D, text: string, x: number): void {
  drawText(context, text, x, MIDDLE_Y, { sizePx: 12, colour: PALETTE.mutedText });
}

function drawMeter(
  context: CanvasRenderingContext2D,
  x: number,
  widthPx: number,
  fraction: number,
  colour: string,
): void {
  const slantPx = 6;
  const bar = (left: number, right: number, halfHeightPx: number, fill: string): void => {
    fillPolygon(
      context,
      [
        [left + slantPx, MIDDLE_Y - halfHeightPx],
        [right + slantPx, MIDDLE_Y - halfHeightPx],
        [right, MIDDLE_Y + halfHeightPx],
        [left, MIDDLE_Y + halfHeightPx],
      ],
      fill,
    );
  };
  bar(x - 2, x + widthPx + 2, 9, PALETTE.mutedText);
  bar(x, x + widthPx, 7, PALETTE.space);
  if (fraction > 0) bar(x, x + widthPx * Math.min(1, fraction), 7, colour);

  context.beginPath();
  for (let segment = 1; segment < METER_SEGMENTS; segment++) {
    const left = x + (widthPx * segment) / METER_SEGMENTS;
    context.moveTo(left + slantPx, MIDDLE_Y - 7);
    context.lineTo(left, MIDDLE_Y + 7);
  }
  context.strokeStyle = PALETTE.outline;
  context.lineWidth = 1.5;
  context.stroke();
}
