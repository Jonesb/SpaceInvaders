import { BOSS } from '../game/config';
import { PALETTE } from './palette';
import { carrierPose, poseFrame } from './poses';
import { drawAt, drawCel, drawPosed, fillCircles, fillPolygon, trimmedCelShape } from './shapes';
import type { CelColours } from './shapes';

const VIOLET: CelColours = { base: PALETTE.violet, shade: PALETTE.violetShade, light: PALETTE.violetLight };
const PLUM: CelColours = { base: PALETTE.plum, shade: PALETTE.plumShade, light: PALETTE.plumLight };
const AMBER: CelColours = { base: PALETTE.amber, shade: PALETTE.amberShade, light: PALETTE.amberLight };
const DEEP: CelColours = { base: PALETTE.violetShade, shade: PALETTE.violetLine, light: PALETTE.violet };

const WINDOWS = [[-40, -25], [-31, -23], [-22, -21], [-40, 25], [-31, 23], [-22, 21]] as const;

function windowPath(sizePx: number): string {
  return WINDOWS.map(
    ([x, y]) => `M${x - sizePx / 2} ${y - sizePx / 2} h${sizePx} v${sizePx} h${-sizePx} Z`,
  ).join(' ');
}

/** A moth-like carrier with its core held between two jaws. */
const HULL = trimmedCelShape(
  'M-66 -34 L-98 -48 L-92 -84 L-40 -116 L40 -120 L98 -92 L84 -50 L100 -24 L100 24 L84 50 L98 92 L40 120 L-40 116 L-92 84 L-98 48 L-66 34 Z',
  'M40 40 L-60 44 L-96.7 55.7 L-92 84 L-40 116 L40 120 L98 92 L84 50 L100 24 L100 -16.2 Z',
  'M-90 -82 L-40 -114 L38 -118 L60 -108 L-30 -102 L-84 -70 Z',
  VIOLET,
  [
    {
      path: 'M36.1 -119.6 L46 -62 L84 -50.6 M46 -62 L24 -34 M36.1 119.6 L46 62 L84 50.6 M46 62 L24 34 M-46 -40 L-14 -32 L4 0 L-14 32 L-46 40 M72 -20 L99.8 -20 M72 20 L99.8 20 M66 -106 L72 -54 M66 106 L72 54',
      colour: PALETTE.violetLine,
      lineWidthPx: 1.8,
    },
    {
      path: `M-66 -32.7 L-52 -28 L-52 28 L-66 32.7 Z M76 -12 h16 v4 h-16 Z M76 -2 h16 v4 h-16 Z M76 8 h16 v4 h-16 Z ${windowPath(7)}`,
      colour: PALETTE.outline,
    },
    {
      path: 'M-58 -21 h10 v2 h-10 Z M-58 -11 h10 v2 h-10 Z M-58 -1 h10 v2 h-10 Z M-58 9 h10 v2 h-10 Z M-58 19 h10 v2 h-10 Z',
      colour: PALETTE.violetLight,
    },
    { path: windowPath(4), colour: PALETTE.amberLight },
  ],
);

/** Wide plates that show from under the wing armour. */
const UNDERPLATES = trimmedCelShape(
  'M-60 -104 L30 -108 L0 -52 L-50 -36 L-70 -44 Z M-60 104 L30 108 L0 52 L-50 36 L-70 44 Z',
  'M-70 -44 L-50 -36 L0 -52 L7.1 -65.2 Z M-61.1 97.3 L-60 104 L30 108 L15 80.1 L-60 84 Z',
  'M-60 -100 L27.9 -104 L30 -108 L-60 -104 Z M-50 40 L1.2 54.2 L0 52 L-50 36 L-63.3 41.3 Z',
  DEEP,
);

const WING_PLATES = trimmedCelShape(
  'M-90 -56 L-50 -98 L20 -100 L-10 -60 L-50 -44 Z M-90 56 L-50 98 L20 100 L-10 60 L-50 44 Z',
  'M0 -74 L-30 -66 L-90 -56 L-50 -44 L-10 -60 L-1.4 -71.4 Z M-20 76 L-74.4 72.4 L-50 98 L20 100 L-0.9 72.2 Z',
  'M-52 -96 L16 -99 L10 -92 L-52 -88 Z M-86 56 L-50 46 L-12 60 L-20 63 L-50 53 Z',
  PLUM,
  [
    {
      path: 'M-59.8 -87.4 L-40.9 -47.9 M-33.1 -98.3 L-22.8 -55.1 M-59.8 87.4 L-40.9 47.9 M-33.1 98.3 L-22.8 55.1',
      colour: PALETTE.outline,
      lineWidthPx: 1.5,
    },
    {
      path: 'M-50.2 -48.2 L-86.9 -59.2 L-90 -56 L-50 -44 L-10 -60 L20 -100 L14.9 -99.9 L-12.5 -63.3 Z M-85.7 54.7 L-90 56 L-50 98 L20 100 L16.9 95.9 L-48.2 94 Z',
      colour: PALETTE.amber,
    },
  ],
);

const CENTRE_PLATE = trimmedCelShape('M20 -34 L70 -22 L70 22 L20 34 L4 0 Z', 'M6.7 5.8 L20 34 L70 22 L70 2.1 Z', 'M22 -32 L66 -21 L60 -17 L20 -25 Z', AMBER, [
  { path: 'M23.5 -32.9 L18 0 L23.5 32.9 M18 0 L30 0', colour: PALETTE.outline, lineWidthPx: 1.5 },
  { path: 'M26 -18 L68 -13 M26 18 L68 13', colour: PALETTE.amberShade, lineWidthPx: 1.5 },
]);

/** The two jaws that hold the core. */
const JAWS = trimmedCelShape(
  'M-54 -48 L-58 -32 L-72 -31 L-86 -36 L-101 -34 L-99 -50 L-82 -56 Z M-54 48 L-58 32 L-72 31 L-86 36 L-101 34 L-99 50 L-82 56 Z',
  'M-74 -38 L-86 -42 L-100.2 -40.2 L-101 -34 L-86 -36 L-72 -31 L-58 -32 L-56.1 -39.8 Z M-82 46 L-99.9 42.4 L-99 50 L-82 56 L-54 48 L-55.4 42.2 Z',
  'M-99 -50 L-82 -56 L-54 -48 L-56 -45 L-82 -52 L-99 -46 Z M-101 34 L-86 36 L-72 31 L-58 32 L-58 34 L-72 34 L-86 39 L-101 37 Z',
  AMBER,
  [
    {
      path: 'M-92.2 -52.2 L-92.9 -35.3 M-81.9 -55.7 L-81.2 -34.5 M-71.5 -52.8 L-69.3 -31.4 M-92.2 52.2 L-92.9 35.3 M-81.9 55.7 L-81.2 34.5 M-71.5 52.8 L-69.3 31.4',
      colour: PALETTE.outline,
      lineWidthPx: 1.8,
    },
  ],
);

const NOZZLE_POSITIONS = [[92, -72], [102, -24], [102, 24], [92, 72]] as const;

/** The same path once for each nozzle. It has to use relative commands after its starting point. */
function atEachNozzle(startX: number, startY: number, path: string): string {
  return NOZZLE_POSITIONS.map(([x, y]) => `M${x + startX} ${y + startY} ${path}`).join(' ');
}

const NOZZLES = trimmedCelShape(
  atEachNozzle(-14, -8, 'l18 -3 l6 2 l0 18 l-6 2 l-18 -3 Z'),
  atEachNozzle(-14, 2, 'l24 0 l0 7 l-6 2 l-18 -3 Z'),
  atEachNozzle(-14, -8, 'l18 -3 l6 2 l0 2 l-24 2 Z'),
  AMBER,
  [{ path: atEachNozzle(4, -10.8, 'l0 21.6'), colour: PALETTE.outline, lineWidthPx: 1.8 }],
);

interface Damage {
  readonly scorches: Path2D;
  readonly cracks: Path2D;
}

/** Battle damage from half health down. It all lies inside the hull, so it needs no clipping. */
const WING_DAMAGE: Damage = {
  scorches: new Path2D(
    'M-34 -92 L-22 -96 L-8 -92 L-14 -84 L-8 -76 L-22 -78 L-32 -72 L-30 -82 Z M-66 62 L-54 58 L-44 66 L-34 64 L-40 76 L-52 74 L-60 80 L-60 70 Z',
  ),
  cracks: new Path2D(
    'M-22 -84 L-10 -68 L0 -72 L10 -52 L4 -40 M-10 -68 L-14 -58 M-50 68 L-34 80 L-22 76',
  ),
};
const HULL_DAMAGE: Damage = {
  scorches: new Path2D('M52 30 L64 28 L76 34 L70 42 L74 50 L60 48 L50 52 L56 40 Z'),
  cracks: new Path2D('M63 38 L48 48 L52 62 L44 70 M48 48 L34 46 M76 -98 L70 -87 L77 -76 L71 -64'),
};

const PORTHOLES = [[40, -84], [58, -78], [40, 84], [58, 78]] as const;

const CORE_X = BOSS.coreOffsetXPx;

/** Draws the boss around the centre of its hull. `coreGlow` runs from 0 to 1. */
export function drawBoss(
  context: CanvasRenderingContext2D,
  isAngry: boolean,
  coreGlow: number,
  seconds: number,
): void {
  for (const [x, y] of NOZZLE_POSITIONS) {
    const flamePx = 22 + Math.sin(seconds * 30 + y) * 6;
    drawAt(context, x, y, () => {
      fillPolygon(context, [[8, -9], [10 + flamePx, 0], [8, 9]], PALETTE.plum);
      fillPolygon(context, [[8, -5.5], [10 + flamePx * 0.6, 0], [8, 5.5]], PALETTE.plumLight);
    });
  }

  const pose = carrierPose(poseFrame(seconds), isAngry);
  drawCel(context, NOZZLES, 3);
  drawCel(context, HULL, 3);
  drawPosed(context, pose.wings, () => {
    drawCel(context, UNDERPLATES, 3);
    drawCel(context, WING_PLATES, 3);
  });
  drawCel(context, CENTRE_PLATE, 3);
  drawPosed(context, pose.jaws, () => {
    drawCel(context, JAWS, 3);
  });

  for (const x of [32, 45, 58]) {
    fillPolygon(context, [[x, -8], [x + 7, -7], [x + 7, 7], [x, 8]], PALETTE.outline);
  }
  for (const [radiusPx, colour] of [[6, PALETTE.outline], [3.5, PALETTE.amberLight]] as const) {
    fillCircles(context, PORTHOLES.map(([x, y]) => [x, y, radiusPx]), colour);
  }

  if (isAngry) {
    drawPosed(context, pose.wings, () => {
      drawDamage(context, WING_DAMAGE);
    });
    drawDamage(context, HULL_DAMAGE);
  }
  drawCore(context, isAngry, coreGlow, seconds);
}

function drawDamage(context: CanvasRenderingContext2D, { scorches, cracks }: Damage): void {
  context.fillStyle = PALETTE.violetLine;
  context.fill(scorches);
  context.lineJoin = 'miter';
  for (const [lineWidthPx, colour] of [[4, PALETTE.outline], [1.5, PALETTE.coral]] as const) {
    context.lineWidth = lineWidthPx;
    context.strokeStyle = colour;
    context.stroke(cracks);
  }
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

  context.save();
  context.beginPath();
  context.ellipse(CORE_X, 0, halfWidthPx * 0.9, halfHeightPx * 0.92, 0, 0, Math.PI * 2);
  context.setLineDash([9, 4]);
  context.lineDashOffset = -seconds * 10;
  context.lineWidth = 2.2;
  context.strokeStyle = isAngry ? PALETTE.coralLight : PALETTE.cyanLight;
  context.stroke();
  context.restore();

  ellipse(pulse * 0.78, isAngry ? PALETTE.coral : PALETTE.cyan);

  context.beginPath();
  for (let blade = 0; blade < 8; blade++) {
    const angle = (blade * Math.PI) / 4 + 0.2;
    const [innerX, innerY] = [Math.cos(angle) * halfWidthPx, Math.sin(angle) * halfHeightPx];
    const outerX = Math.cos(angle + 0.5) * halfWidthPx;
    const outerY = Math.sin(angle + 0.5) * halfHeightPx;
    context.moveTo(CORE_X + innerX * pulse * 0.4, innerY * pulse * 0.4);
    context.lineTo(CORE_X + outerX * pulse * 0.78, outerY * pulse * 0.78);
  }
  context.lineWidth = 1.5;
  context.strokeStyle = isAngry ? PALETTE.coralShade : PALETTE.cyanShade;
  context.stroke();

  ellipse(pulse * (0.45 + coreGlow * 0.2), PALETTE.hullLight);
}
