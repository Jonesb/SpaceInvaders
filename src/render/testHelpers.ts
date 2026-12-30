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
  /** The angles that the drawing was rotated by since the last call. */
  takeRotations: () => number[];
  /** The texts written since the last call. */
  takeTexts: () => string[];
  /** The fill colours chosen since the last call. */
  takeFillColours: () => unknown[];
} {
  let fillColours: unknown[] = [];
  const transform = vi.fn<(...values: number[]) => void>();
  const rotate = vi.fn<(radians: number) => void>();
  const fillText = vi.fn<(text: string) => void>();
  const canvas = { width: 960, height: 540 };
  const context: object = new Proxy(
    { transform, rotate, fillText, canvas },
    {
      has: () => true,
      get: (target, name) => {
        if (name === 'transform') return target.transform;
        if (name === 'rotate') return target.rotate;
        if (name === 'fillText') return target.fillText;
        return name === 'canvas' ? target.canvas : () => undefined;
      },
      set: (_, name, value: unknown) => {
        if (name === 'fillStyle') fillColours.push(value);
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
    takeFillColours: () => {
      const colours = fillColours;
      fillColours = [];
      return colours;
    },
  };
}

function isContext(value: object): value is CanvasRenderingContext2D {
  return 'transform' in value && 'canvas' in value;
}
