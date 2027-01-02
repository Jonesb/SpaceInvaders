import { vi } from 'vitest';

export type Transform = readonly number[];

/** Node has no Path2D, and the renderer builds its paths as it loads. This one draws nothing. */
export class FakePath2D {
  /** The paths that were added, and where they were moved to. */
  readonly added: { readonly path: FakePath2D; readonly transform: DOMMatrix2DInit }[] = [];
  readonly rects: (readonly number[])[] = [];

  constructor(readonly data = '') {}

  addPath(path: FakePath2D, transform: DOMMatrix2DInit): void {
    this.added.push({ path, transform });
  }

  rect(...sides: number[]): void {
    this.rects.push(sides);
  }
}

/** Node has no canvas, so this one draws nothing and records how the parts of ships were posed. */
export function createRecorder(): {
  context: CanvasRenderingContext2D;
  /** The transforms since the last call, one for each posed part. */
  takePoses: () => Transform[];
  /** How far the origin was moved each time since the last call. */
  takeShifts: () => (readonly number[])[];
  /** The scales, across and down, that the drawing took on since the last call. */
  takeScales: () => (readonly number[])[];
  /** The angles that the drawing was rotated by since the last call. */
  takeRotations: () => number[];
  /** The texts written since the last call. */
  takeTexts: () => string[];
  /** The dashed lines drawn since the last call, each as its two ends. */
  takeDashedLines: () => (readonly [from: readonly number[], to: readonly number[]])[];
  /** Every straight line since the last call, dashed or not, as its two ends. */
  takeLines: () => (readonly [from: readonly number[], to: readonly number[]])[];
  /** The colours of the straight lines from a point since the last call, in the order of drawing. */
  takeLineColours: (from: readonly number[]) => unknown[];
  /** The fill colours chosen since the last call. */
  takeFillColours: () => unknown[];
  /** The opacities chosen since the last call. */
  takeOpacities: () => unknown[];
  /** The data of the paths stroked since the last call. */
  takeStrokedPaths: () => string[];
  /** The heights of the corners of the polygons filled with a colour since the last call. */
  takeFilledTips: (colour: string) => number[];
  /** The corners of the polygons filled with a colour since the last call. */
  takeFilledPolygons: (colour: string) => (readonly (readonly number[])[])[];
} {
  let strokedPaths: string[] = [];
  let strokedLines: { colour: unknown; from: readonly number[] }[] = [];
  let strokeColour: unknown;
  let start: readonly number[] = [];
  let fills: { colour: unknown; corners: (readonly number[])[] }[] = [];
  let corners: (readonly number[])[] = [];
  let fillColour: unknown;
  const beginPath = (): void => {
    corners = [];
  };
  const fill = (path?: unknown): void => {
    if (path === undefined) fills.push({ colour: fillColour, corners });
  };
  const stroke = (path?: unknown): void => {
    if (path instanceof FakePath2D) strokedPaths.push(path.data);
    else strokedLines.push({ colour: strokeColour, from: start });
  };
  let fillColours: unknown[] = [];
  let opacities: unknown[] = [];
  const transform = vi.fn<(...values: number[]) => void>();
  const rotate = vi.fn<(radians: number) => void>();
  const translate = vi.fn<(...shift: number[]) => void>();
  const scale = vi.fn<(...factors: number[]) => void>();
  const fillText = vi.fn<(text: string) => void>();
  let dashedLines: (readonly [readonly number[], readonly number[]])[] = [];
  let lines: (readonly [readonly number[], readonly number[]])[] = [];
  let isDashed = false;
  let pen: readonly number[] = [];
  const setLineDash = (segments: readonly number[]): void => {
    isDashed = segments.length > 0;
  };
  const restore = (): void => {
    isDashed = false;
  };
  const moveTo = (...point: number[]): void => {
    pen = point;
    start = point;
  };
  const lineTo = (...point: number[]): void => {
    lines.push([pen, point]);
    if (isDashed) dashedLines.push([pen, point]);
    corners.push(point);
    pen = point;
  };
  const canvas = { width: 960, height: 540 };
  const context: object = new Proxy(
    { transform, translate, scale, rotate, fillText, canvas, setLineDash, restore, moveTo, lineTo, beginPath, fill, stroke },
    {
      has: () => true,
      get: (target, name): unknown =>
        name in target ? Reflect.get(target, name) : () => undefined,
      set: (_, name, value: unknown) => {
        if (name === 'fillStyle') {
          fillColours.push(value);
          fillColour = value;
        }
        if (name === 'strokeStyle') strokeColour = value;
        if (name === 'globalAlpha') opacities.push(value);
        return true;
      },
    },
  );
  if (!isContext(context)) throw new Error('The recorder cannot stand in for a canvas context');
  return {
    context,
    takePoses: () => {
      const poses = transform.mock.calls.map((values) => [...values]);
      transform.mockClear();
      return poses;
    },
    takeShifts: () => {
      const shifts = translate.mock.calls.map((shift) => [...shift]);
      translate.mockClear();
      return shifts;
    },
    takeScales: () => {
      const scales = scale.mock.calls.map((factors) => [...factors]);
      scale.mockClear();
      return scales;
    },
    takeRotations: () => {
      const rotations = rotate.mock.calls.map(([radians]) => radians);
      rotate.mockClear();
      return rotations;
    },
    takeTexts: () => {
      const texts = fillText.mock.calls.map(([text]) => text);
      fillText.mockClear();
      return texts;
    },
    takeDashedLines: () => {
      const lines = dashedLines;
      dashedLines = [];
      return lines;
    },
    takeLines: () => {
      const taken = lines;
      lines = [];
      return taken;
    },
    takeLineColours: (from) => {
      const taken = strokedLines.filter((line) => String(line.from) === String(from));
      strokedLines = [];
      return taken.map(({ colour }) => colour);
    },
    takeFillColours: () => {
      const colours = fillColours;
      fillColours = [];
      return colours;
    },
    takeOpacities: () => {
      const taken = opacities;
      opacities = [];
      return taken;
    },
    takeStrokedPaths: () => {
      const paths = strokedPaths;
      strokedPaths = [];
      return paths;
    },
    takeFilledTips: (colour) => {
      const tips = fills.filter((filled) => filled.colour === colour);
      fills = [];
      return tips.flatMap((filled) => filled.corners.flatMap((corner) => corner.slice(1)));
    },
    takeFilledPolygons: (colour) => {
      const taken = fills.filter((filled) => filled.colour === colour);
      fills = [];
      return taken.map((filled) => filled.corners);
    },
  };
}

type Matrix = readonly [a: number, b: number, c: number, d: number, e: number, f: number];

/**
 * The highest and the lowest place that the outlines of shapes reach. It follows every transform, and
 * takes the corners of paths with only straight lines and absolute commands.
 */
export function outlinedHeights(draw: (context: CanvasRenderingContext2D) => void): {
  readonly topPx: number;
  readonly bottomPx: number;
} {
  let matrix: Matrix = [1, 0, 0, 1, 0, 0];
  let lineWidth = 1;
  const saved: Matrix[] = [];
  const heights: number[] = [];
  const transform = (a: number, b: number, c: number, d: number, e: number, f: number): void => {
    const [ma, mb, mc, md, me, mf] = matrix;
    matrix = [
      ma * a + mc * b,
      mb * a + md * b,
      ma * c + mc * d,
      mb * c + md * d,
      ma * e + mc * f + me,
      mb * e + md * f + mf,
    ];
  };
  const stroke = (path?: unknown): void => {
    if (!(path instanceof FakePath2D)) return;
    const [, b, , d, , f] = matrix;
    const halfLinePx = (lineWidth / 2) * Math.hypot(b, d);
    for (const [, x, y] of path.data.matchAll(/(-?[\d.]+) (-?[\d.]+)/g)) {
      const height = b * Number(x) + d * Number(y) + f;
      heights.push(height - halfLinePx, height + halfLinePx);
    }
  };
  const context: object = new Proxy(
    {
      canvas: { width: 960, height: 540 },
      transform,
      stroke,
      save: () => saved.push(matrix),
      restore: () => {
        matrix = saved.pop() ?? matrix;
      },
      translate: (x: number, y: number) => {
        transform(1, 0, 0, 1, x, y);
      },
      scale: (x: number, y: number) => {
        transform(x, 0, 0, y, 0, 0);
      },
      rotate: (radians: number) => {
        const [cos, sin] = [Math.cos(radians), Math.sin(radians)];
        transform(cos, sin, -sin, cos, 0, 0);
      },
    },
    {
      has: () => true,
      get: (target, name): unknown => (name in target ? Reflect.get(target, name) : () => undefined),
      set: (_, name, value: unknown) => {
        if (name === 'lineWidth') lineWidth = Number(value);
        return true;
      },
    },
  );
  if (!isContext(context)) throw new Error('This cannot stand in for a canvas context');
  draw(context);
  return { topPx: Math.min(...heights), bottomPx: Math.max(...heights) };
}

function isContext(value: object): value is CanvasRenderingContext2D {
  return 'transform' in value && 'canvas' in value;
}
