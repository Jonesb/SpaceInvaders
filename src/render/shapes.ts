import { PALETTE } from './palette';
import type { PartPose } from './poses';

const FONT_FAMILY = '"Arial Black", "Segoe UI Black", "Helvetica Neue", system-ui, sans-serif';

/** A shape in the house style: one flat colour, one hard shadow and one hard highlight. */
export interface CelShape {
  readonly outline: Path2D;
  /** Fills the whole outline, under the layers. */
  readonly colour: string;
  /** From back to front. */
  readonly layers: readonly CelLayer[];
  readonly marks: readonly CelMark[];
  /** Whether the outline has to cut off detail that spills over it. */
  readonly needsClip: boolean;
}

interface CelLayer {
  readonly path: Path2D;
  readonly colour: string;
  readonly fillRule: CanvasFillRule;
}

/** A hard-edged surface detail, such as a panel line or a vent. */
interface CelMark {
  readonly path: Path2D;
  readonly colour: string;
  /** Draws the path as a line. Without it, the path is filled. */
  readonly lineWidthPx?: number;
}

export interface CelColours {
  readonly base: string;
  readonly shade: string;
  readonly light: string;
}

/** A mark whose path is still SVG path data. */
export type MarkData = Omit<CelMark, 'path'> & { readonly path: string };

/** Takes SVG path data. The shadow, highlight and marks may spill over, because the outline clips them. */
export function celShape(
  outline: string,
  shade: string,
  light: string,
  colours: CelColours,
  marks: readonly MarkData[] = [],
): CelShape {
  return {
    outline: new Path2D(outline),
    colour: colours.base,
    layers: [
      { path: new Path2D(shade), colour: colours.shade, fillRule: 'nonzero' },
      { path: new Path2D(light), colour: colours.light, fillRule: 'nonzero' },
    ],
    marks: marks.map(toMark),
    needsClip: true,
  };
}

function toMark(mark: MarkData): CelMark {
  return { ...mark, path: new Path2D(mark.path) };
}

/** Larger than any ship, so that its edge never shows. */
const SURROUND_PX = 400;

/**
 * Takes only the outline, and lights it from above. The highlight is what is left along the top
 * when the shape is moved down, and the shadow is what is left along the bottom when it is moved up.
 */
export function offsetCelShape(
  outline: string,
  colours: CelColours,
  marks: readonly MarkData[] = [],
  shadePx = 5,
  lightPx = 2.5,
): CelShape {
  const lit = new Path2D();
  lit.addPath(new Path2D(outline), shiftedBy(lightPx * 0.4, lightPx));
  const shaded = new Path2D();
  shaded.rect(-SURROUND_PX / 2, -SURROUND_PX / 2, SURROUND_PX, SURROUND_PX);
  shaded.addPath(new Path2D(outline), shiftedBy(-shadePx * 0.4, -shadePx));
  return {
    outline: new Path2D(outline),
    colour: colours.light,
    layers: [
      { path: lit, colour: colours.base, fillRule: 'nonzero' },
      { path: shaded, colour: colours.shade, fillRule: 'evenodd' },
    ],
    marks: marks.map(toMark),
    needsClip: true,
  };
}

/** A plain object, because Node has no `DOMMatrix` for the tests. */
function shiftedBy(xPx: number, yPx: number): DOMMatrix2DInit {
  return { a: 1, b: 0, c: 0, d: 1, e: xPx, f: yPx };
}

/** Adds the mirror image below to path data for the half above. It takes only absolute commands. */
export function symmetric(path: string): string {
  const mirrored = path.replace(
    /(-?[\d.]+) (-?[\d.]+)/g,
    (_, x: string, y: string) => `${x} ${-Number(y)}`,
  );
  return `${path} ${mirrored}`;
}

/**
 * A shape that is drawn without a clip, because clipping is the slowest part of drawing one.
 * Every detail has to end at the outline. The line around the shape hides an overlap of up to
 * a third of its width.
 */
export function trimmedCelShape(...args: Parameters<typeof celShape>): CelShape {
  return { ...celShape(...args), needsClip: false };
}

export function drawCel(
  context: CanvasRenderingContext2D,
  shape: CelShape,
  outlineWidthPx = 2.5,
): void {
  context.fillStyle = shape.colour;
  context.fill(shape.outline);
  context.save();
  if (shape.needsClip) context.clip(shape.outline);
  for (const { path, colour, fillRule } of shape.layers) {
    context.fillStyle = colour;
    context.fill(path, fillRule);
  }
  for (const { path, colour, lineWidthPx } of shape.marks) {
    if (lineWidthPx === undefined) {
      context.fillStyle = colour;
      context.fill(path);
    } else {
      context.strokeStyle = colour;
      context.lineWidth = lineWidthPx;
      context.stroke(path);
    }
  }
  context.restore();

  context.strokeStyle = PALETTE.outline;
  context.lineWidth = outlineWidthPx;
  context.lineJoin = 'round';
  context.stroke(shape.outline);
}

/** Draws with the origin moved to a position, and puts everything back afterwards. */
export function drawAt(
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  draw: () => void,
  scale = 1,
): void {
  context.save();
  context.translate(x, y);
  context.scale(scale, scale);
  draw();
  context.restore();
}

/** Draws one part of a ship in its pose, and puts everything back afterwards. */
export function drawPosed(
  context: CanvasRenderingContext2D,
  { scaleX, scaleY, pivotYPx, shiftXPx, shiftYPx, skewX, turnRadians }: PartPose,
  draw: () => void,
): void {
  const cos = Math.cos(turnRadians);
  const sin = Math.sin(turnRadians);
  const pivotShiftPx = pivotYPx * (1 - scaleY);
  context.save();
  context.transform(
    scaleX * cos,
    scaleX * sin,
    skewX * cos - scaleY * sin,
    skewX * sin + scaleY * cos,
    shiftXPx - pivotShiftPx * sin,
    shiftYPx + pivotShiftPx * cos,
  );
  draw();
  context.restore();
}

export function fillPolygon(
  context: CanvasRenderingContext2D,
  points: readonly (readonly [x: number, y: number])[],
  colour: string,
): void {
  context.beginPath();
  for (const [x, y] of points) context.lineTo(x, y);
  context.closePath();
  context.fillStyle = colour;
  context.fill();
}

export function fillCircle(
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  radiusPx: number,
  colour: string,
): void {
  context.beginPath();
  context.arc(x, y, radiusPx, 0, Math.PI * 2);
  context.fillStyle = colour;
  context.fill();
}

/** Fills circles of one colour together, which is much faster than one at a time. */
export function fillCircles(
  context: CanvasRenderingContext2D,
  circles: readonly (readonly [x: number, y: number, radiusPx: number])[],
  colour: string,
): void {
  context.beginPath();
  for (const [x, y, radiusPx] of circles) {
    context.moveTo(x + radiusPx, y);
    context.arc(x, y, radiusPx, 0, Math.PI * 2);
  }
  context.fillStyle = colour;
  context.fill();
}

export function fillStar(
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  radiusPx: number,
  spikes: number,
  colour: string,
): void {
  const points = Array.from({ length: spikes * 2 }, (_, i) => {
    const reachPx = i % 2 === 0 ? radiusPx : radiusPx * 0.4;
    const angle = (i * Math.PI) / spikes;
    return [x + Math.cos(angle) * reachPx, y + Math.sin(angle) * reachPx] as const;
  });
  fillPolygon(context, points, colour);
}

export interface TextStyle {
  readonly sizePx: number;
  readonly colour?: string;
  readonly align?: CanvasTextAlign;
  readonly isItalic?: boolean;
  /** Adds a dark edge, for text on top of the action. */
  readonly outlineWidthPx?: number;
}

export function drawText(
  context: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  style: TextStyle,
): void {
  context.font = `${style.isItalic === true ? 'italic ' : ''}900 ${style.sizePx}px ${FONT_FAMILY}`;
  context.textAlign = style.align ?? 'left';
  context.textBaseline = 'middle';
  if (style.outlineWidthPx !== undefined) {
    context.strokeStyle = PALETTE.outline;
    context.lineWidth = style.outlineWidthPx;
    context.lineJoin = 'round';
    context.strokeText(text, x, y);
  }
  context.fillStyle = style.colour ?? PALETTE.text;
  context.fillText(text, x, y);
}
