import { BOSS } from '../game/config';
import { PALETTE } from './palette';
import { celShape, drawCel, fillCircle, fillPolygon } from './shapes';
import type { CelColours } from './shapes';

const VIOLET: CelColours = { base: PALETTE.violet, shade: PALETTE.violetShade, light: PALETTE.violetLight };
const PLUM: CelColours = { base: PALETTE.plum, shade: PALETTE.plumShade, light: PALETTE.plumLight };
const AMBER: CelColours = { base: PALETTE.amber, shade: PALETTE.amberShade, light: PALETTE.amberLight };

/** A moth-like carrier with its core held between two jaws. */
const HULL = celShape(
  'M-66 -34 L-98 -48 L-92 -84 L-40 -116 L40 -120 L98 -92 L84 -50 L100 -24 L100 24 L84 50 L98 92 L40 120 L-40 116 L-92 84 L-98 48 L-66 34 Z',
  'M-110 60 L-60 44 L40 40 L104 -20 L104 130 L-110 130 Z',
  'M-90 -82 L-40 -114 L38 -118 L60 -108 L-30 -102 L-84 -70 Z',
  VIOLET,
);

const ARMOUR = [
  celShape(
    'M-90 -56 L-50 -98 L20 -100 L-10 -60 L-50 -44 Z',
    'M-90 -56 L-30 -66 L0 -74 L-10 -56 L-50 -40 Z',
    'M-52 -96 L16 -99 L10 -92 L-52 -88 Z',
    PLUM,
  ),
  celShape(
    'M-90 56 L-50 98 L20 100 L-10 60 L-50 44 Z',
    'M-80 72 L-20 76 L10 70 L24 104 L-52 104 Z',
    'M-86 56 L-50 46 L-12 60 L-20 63 L-50 53 Z',
    PLUM,
  ),
  celShape('M20 -34 L70 -22 L70 22 L20 34 L4 0 Z', 'M4 6 L72 2 L72 40 L10 40 Z', 'M22 -32 L66 -21 L60 -17 L20 -25 Z', AMBER),
];

const CORE_X = BOSS.coreOffsetXPx;

/** Draws the boss around the centre of its hull. `coreGlow` runs from 0 to 1. */
export function drawBoss(
  context: CanvasRenderingContext2D,
  isAngry: boolean,
  coreGlow: number,
  seconds: number,
): void {
  for (const y of [-72, -24, 24, 72]) {
    const flamePx = 22 + Math.sin(seconds * 30 + y) * 6;
    fillPolygon(context, [[88, y - 9], [94 + flamePx, y], [88, y + 9]], PALETTE.plumLight);
  }

  drawCel(context, HULL, 3);
  for (const part of ARMOUR) drawCel(context, part, 3);

  for (const x of [32, 45, 58]) {
    fillPolygon(context, [[x, -8], [x + 7, -7], [x + 7, 7], [x, 8]], PALETTE.outline);
  }
  for (const [x, y] of [[40, -84], [58, -78], [40, 84], [58, 78]] as const) {
    fillCircle(context, x, y, 6, PALETTE.outline);
    fillCircle(context, x, y, 3.5, PALETTE.amberLight);
  }

  drawCore(context, isAngry, coreGlow, seconds);
}

/** The bright core marks the only place that takes damage. It turns coral at half health. */
function drawCore(
  context: CanvasRenderingContext2D,
  isAngry: boolean,
  coreGlow: number,
  seconds: number,
): void {
  const halfWidthPx = BOSS.core.widthPx / 2;
  const halfHeightPx = BOSS.core.heightPx / 2;
  const pulse = 0.85 + Math.sin(seconds * (isAngry ? 9 : 4)) * 0.1;
  const ellipse = (scale: number, colour: string): void => {
    context.beginPath();
    context.ellipse(CORE_X, 0, halfWidthPx * scale, halfHeightPx * scale, 0, 0, Math.PI * 2);
    context.fillStyle = colour;
    context.fill();
  };
  if (coreGlow > 0) ellipse(1.12 + coreGlow * 0.14, isAngry ? PALETTE.coralLight : PALETTE.cyanLight);
  ellipse(1.12, PALETTE.outline);
  ellipse(1, isAngry ? PALETTE.coralShade : PALETTE.cyanShade);
  ellipse(pulse * 0.85, isAngry ? PALETTE.coral : PALETTE.cyan);
  ellipse(pulse * (0.45 + coreGlow * 0.2), PALETTE.hullLight);
}
