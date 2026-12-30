import { FIELD } from '../game/config';
import { LEVELS } from '../game/levels';
import { summariseLevel } from '../game/summary';
import type { Run } from '../game/types';
import { PALETTE } from './palette';
import { drawText, fillPolygon } from './shapes';

const LEFT_X = 250;
const RIGHT_X = 710;

/** Shows how a finished level earned its bonuses, and the score with them. */
export function drawSummary(context: CanvasRenderingContext2D, run: Run): void {
  const summary = summariseLevel(run);
  const levelNumber = run.levelIndex + 1;
  const centreX = FIELD.widthPx / 2;

  // The same slanted panel as the banners, but tall enough for six lines.
  fillPolygon(context, [[0, 116], [960, 84], [960, 446], [0, 478]], PALETTE.cyan);
  fillPolygon(context, [[0, 124], [960, 92], [960, 438], [0, 470]], PALETTE.outline);
  fillPolygon(context, [[0, 131], [960, 99], [960, 101], [0, 133]], PALETTE.violet);
  fillPolygon(context, [[0, 461], [960, 429], [960, 431], [0, 463]], PALETTE.violet);

  drawText(context, `LEVEL ${levelNumber} COMPLETE`, centreX, 160, {
    sizePx: 48,
    align: 'center',
    isItalic: true,
    colour: PALETTE.cyan,
  });

  const rows = [
    [`Time ${formatTime(summary.seconds)}`, summary.timeBonus],
    [`Accuracy ${summary.accuracyPercent}%`, summary.accuracyBonus],
    [`Enemies destroyed ${summary.destroyedCount}/${summary.enemyCount}`, summary.enemyBonus],
  ] as const;
  rows.forEach(([label, bonus], i) => {
    drawRow(context, label, `+${formatPoints(bonus)}`, 220 + i * 32);
  });
  context.fillStyle = PALETTE.violet;
  context.fillRect(LEFT_X, 306, RIGHT_X - LEFT_X, 2);
  drawRow(context, 'Bonus', `+${formatPoints(summary.totalBonus)}`, 330, PALETTE.cyan);
  drawRow(context, 'Score', formatPoints(run.score + summary.totalBonus), 362);

  const isLast = levelNumber === LEVELS.length;
  drawText(
    context,
    isLast ? 'Press Enter to finish' : `Press Enter for level ${levelNumber + 1}`,
    centreX,
    412,
    { sizePx: 20, align: 'center', colour: PALETTE.coralLight },
  );
}

function drawRow(
  context: CanvasRenderingContext2D,
  label: string,
  points: string,
  y: number,
  colour: string = PALETTE.text,
): void {
  drawText(context, label, LEFT_X, y, { sizePx: 20, colour });
  drawText(context, points, RIGHT_X, y, { sizePx: 20, align: 'right', colour });
}

function formatTime(seconds: number): string {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

function formatPoints(points: number): string {
  return points.toLocaleString('en-GB');
}
