import { vi } from 'vitest';

export type Transform = readonly number[];

/** Node has no canvas, so this one draws nothing and records how the parts of ships were posed. */
export function createRecorder(): {
  context: CanvasRenderingContext2D;
  /** The transforms since the last call, one for each posed part. */
  takePoses: () => Transform[];
} {
  const transform = vi.fn<(...values: number[]) => void>();
  const canvas = { width: 960, height: 540 };
  const context: object = new Proxy(
    { transform, canvas },
    {
      has: () => true,
      get: (target, name) => {
        if (name === 'transform') return target.transform;
        return name === 'canvas' ? target.canvas : () => undefined;
      },
      set: () => true,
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
  };
}

function isContext(value: object): value is CanvasRenderingContext2D {
  return 'transform' in value && 'canvas' in value;
}
