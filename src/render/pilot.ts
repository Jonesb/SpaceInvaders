import { PALETTE } from './palette';
import { celShape, drawCel, fillCircle, fillPolygon } from './shapes';
import type { CelColours } from './shapes';

const HAIR: CelColours = { base: PALETTE.coral, shade: PALETTE.coralShade, light: PALETTE.coralLight };
const SKIN: CelColours = { base: PALETTE.skin, shade: PALETTE.skinShade, light: PALETTE.skinLight };
const SUIT: CelColours = { base: PALETTE.hull, shade: PALETTE.hullShade, light: PALETTE.hullLight };
const TRIM: CelColours = { base: PALETTE.cyan, shade: PALETTE.cyanShade, light: PALETTE.cyanLight };

const BACK_HAIR = celShape(
  'M-56 -44 L-74 4 L-62 8 L-80 48 L-58 44 L-60 74 L-30 58 L30 58 L56 78 L58 46 L78 54 L64 10 L76 6 L56 -44 L0 -84 Z',
  'M-80 20 L-40 -10 L40 -10 L84 20 L84 90 L-80 90 Z',
  'M0 0 Z',
  HAIR,
);
const NECK = celShape('M-15 40 L-17 88 L17 88 L15 40 Z', 'M-18 40 L18 40 L18 70 L-4 66 Z', 'M0 0 Z', SKIN);
const SUIT_BODY = celShape(
  'M-20 78 L-72 98 L-98 152 L98 152 L72 98 L20 78 L0 100 Z',
  'M22 78 L30 152 L100 152 L74 96 Z M-60 120 L-52 152 L-70 152 Z',
  'M-66 98 L-28 84 L-34 92 L-74 108 Z',
  SUIT,
);
const COLLAR = celShape(
  'M-24 70 L-34 92 L0 122 L34 92 L24 70 L0 98 Z',
  'M0 98 L24 70 L36 92 L0 124 Z',
  'M-24 72 L-31 90 L-27 92 L-20 77 Z',
  TRIM,
);
const FACE = celShape(
  'M-46 -30 C-49 6 -40 26 -24 42 L0 60 L24 42 C40 26 49 6 46 -30 C38 -64 -38 -64 -46 -30 Z',
  'M-50 -50 L50 -50 L50 -8 L40 -14 L28 -6 L12 -14 L-2 -4 L-18 -14 L-32 -4 L-50 -14 Z M50 -10 L36 14 L30 34 L12 54 L50 60 Z',
  'M-38 18 L-32 14 L-28 24 L-34 28 Z',
  SKIN,
);
const FRINGE = celShape(
  'M-60 6 L-62 -34 L-44 -70 L-52 -78 L-24 -86 L-14 -98 L6 -90 L34 -92 L36 -80 L54 -64 L62 -30 L58 10 L46 -22 L38 -2 L26 -32 L10 -2 L2 -34 L-16 0 L-24 -32 L-40 2 L-46 -24 Z',
  'M-64 10 L-48 -30 L-30 -38 L-24 -26 L-6 -40 L4 -28 L20 -38 L30 -24 L44 -34 L64 -60 L64 14 L46 -20 L38 0 L26 -30 L10 0 L2 -32 L-16 2 L-24 -30 L-40 4 L-46 -22 Z',
  'M-46 -58 L-30 -66 L-26 -58 L-12 -68 L-6 -58 L10 -68 L16 -58 L30 -64 L28 -56 L12 -50 L6 -56 L-8 -50 L-16 -56 L-30 -48 Z',
  HAIR,
);

/** Mirrored for the right eye, apart from the highlights, which stay on the light's side. */
const EYE_WHITE = new Path2D('M-15 0 C-12 -13 8 -15 14 -4 L10 12 C4 17 -7 16 -11 10 Z');
const EYE_LID = new Path2D('M-20 2 C-15 -16 8 -20 16 -6 L13 -3 C5 -11 -8 -10 -14 2 Z');

/**
 * Draws the pilot's head and shoulders around the centre of her face,
 * reaching about 100 px above it and 150 px below.
 */
export function drawPilot(context: CanvasRenderingContext2D): void {
  drawCel(context, BACK_HAIR, 3);
  drawCel(context, NECK, 3);
  drawCel(context, SUIT_BODY, 3);
  fillPolygon(context, [[-84, 122], [-66, 104], [-58, 106], [-76, 134]], PALETTE.coral);
  fillPolygon(context, [[84, 122], [66, 104], [58, 106], [76, 134]], PALETTE.coralShade);
  drawCel(context, COLLAR, 3);
  drawCel(context, FACE, 3);

  drawEye(context, -21, 1);
  drawEye(context, 21, -1);
  drawMouthAndNose(context);

  drawCel(context, FRINGE, 3);
  drawBrow(context, 1);
  drawBrow(context, -1);
  drawHeadset(context);
}

function drawEye(context: CanvasRenderingContext2D, x: number, side: 1 | -1): void {
  context.save();
  context.translate(x, 11);

  context.save();
  context.scale(side, 1);
  context.fillStyle = PALETTE.hullLight;
  context.fill(EYE_WHITE);
  context.clip(EYE_WHITE);
  context.beginPath();
  context.ellipse(1, 1, 10, 14, 0, 0, Math.PI * 2);
  context.fillStyle = PALETTE.cyanShade;
  context.fill();
  context.beginPath();
  context.ellipse(1, 7, 8, 8, 0, 0, Math.PI * 2);
  context.fillStyle = PALETTE.cyan;
  context.fill();
  context.beginPath();
  context.ellipse(1, 0, 4.5, 7, 0, 0, Math.PI * 2);
  context.fillStyle = PALETTE.outline;
  context.fill();
  context.restore();

  fillCircle(context, -4, -5, 4, PALETTE.hullLight);
  fillCircle(context, 5, 7, 2, PALETTE.hullLight);

  context.scale(side, 1);
  context.fillStyle = PALETTE.outline;
  context.fill(EYE_LID);
  context.restore();
}

function drawBrow(context: CanvasRenderingContext2D, side: 1 | -1): void {
  context.beginPath();
  context.moveTo(-37 * side, -14);
  context.lineTo(-11 * side, -9);
  context.strokeStyle = PALETTE.outline;
  context.lineWidth = 3;
  context.lineCap = 'round';
  context.stroke();
}

function drawMouthAndNose(context: CanvasRenderingContext2D): void {
  context.strokeStyle = PALETTE.outline;
  context.lineCap = 'round';
  context.lineWidth = 2;
  context.beginPath();
  context.moveTo(2, 25);
  context.lineTo(0, 29);
  context.moveTo(-9, 39);
  context.quadraticCurveTo(1, 45, 11, 37);
  context.stroke();
}

function drawHeadset(context: CanvasRenderingContext2D): void {
  context.beginPath();
  context.moveTo(-54, 20);
  context.quadraticCurveTo(-48, 48, -24, 50);
  context.strokeStyle = PALETTE.outline;
  context.lineWidth = 6;
  context.stroke();
  context.strokeStyle = PALETTE.hullShade;
  context.lineWidth = 2.5;
  context.stroke();
  fillCircle(context, -23, 50, 5, PALETTE.outline);
  fillCircle(context, -23, 50, 3, PALETTE.cyan);
  for (const [radiusPx, colour] of [[15, PALETTE.outline], [12, PALETTE.hull], [7, PALETTE.cyan]] as const) {
    fillCircle(context, -56, 10, radiusPx, colour);
  }
}
