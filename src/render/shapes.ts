import { PALETTE } from './palette';
import type { PartPose } from './poses';

const FONT_FAMILY = '"Arial Black", "Segoe UI Black", "Helvetica Neue", system-ui, sans-serif';

/** A shape in the house style: one flat colour, one hard shadow and one hard highlight. */
export interface CelShape {
  readonly outline: Path2D;
  readonly shade: Path2D;
  readonly light: Path2D;
  readonly colours: CelColours;
  readonly marks: readonly CelMark[];
  /** Whether the outline has to cut off detail that spills over it. */
  readonly needsClip: boolean;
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

/** Takes SVG path data. The shadow, highlight and marks may spill over, because the outline clips them. */
export function celShape(
  outline: string,
  shade: string,
  light: string,
  colours: CelColours,
  marks: readonly (Omit<CelMark, 'path'> & { readonly path: string })[] = [],
): CelShape {
  return {
    outline: new Path2D(outline),
    shade: new Path2D(shade),
    light: new Path2D(light),
    colours,
    marks: marks.map((mark) => ({ ...mark, path: new Path2D(mark.path) })),
    needsClip: true,
  };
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
  context.fillStyle = shape.colours.base;
  context.fill(shape.outline);
  context.save();
  if (shape.needsClip) context.clip(shape.outline);
  context.fillStyle = shape.colours.shade;
  context.fill(shape.shade);
  context.fillStyle = shape.colours.light;
  context.fill(shape.light);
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
  { scaleY, pivotYPx, shiftXPx, skewX }: PartPose,
  draw: () => void,
): void {
  context.save();
  context.transform(1, 0, skewX, scaleY, shiftXPx, pivotYPx * (1 - scaleY));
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
