import { beforeAll, describe, expect, it, vi } from 'vitest';
import { REST } from './poses';
import type { PartPose } from './poses';
import { drawPosed, offsetCelShape, symmetric } from './shapes';
import { createRecorder, FakePath2D } from './testHelpers';

beforeAll(() => {
  vi.stubGlobal('Path2D', FakePath2D);
});

describe('drawPosed', () => {
  /** Where a pose puts a point of the drawing. */
  function place(pose: Partial<PartPose>, x: number, y: number): { x: number; y: number } {
    const { context, takePoses } = createRecorder();
    drawPosed(context, { ...REST, ...pose }, () => undefined);
    const [a = NaN, b = NaN, c = NaN, d = NaN, e = NaN, f = NaN] = takePoses()[0] ?? [];
    return { x: a * x + c * y + e, y: b * x + d * y + f };
  }

  it.each([
    ['the resting pose', {}, [10, 20]],
    ['a stretch', { scaleX: 2, scaleY: 0.5 }, [20, 10]],
    ['a stretch from a pivot', { scaleY: 0.5, pivotYPx: 4 }, [10, 12]],
    ['a shift', { shiftXPx: 3, shiftYPx: -5 }, [13, 15]],
    ['a skew', { skewX: 0.5 }, [20, 20]],
    ['a quarter turn', { turnRadians: Math.PI / 2 }, [-20, 10]],
    ['a quarter turn after a stretch, and then a shift', { scaleX: 2, turnRadians: Math.PI / 2, shiftXPx: 1 }, [-19, 20]],
  ] as const)('applies %s', (_, pose, [x, y]) => {
    const placed = place(pose, 10, 20);
    expect(placed.x).toBeCloseTo(x);
    expect(placed.y).toBeCloseTo(y);
  });
});

describe('offsetCelShape', () => {
  const colours = { base: 'base', shade: 'shade', light: 'light' };

  it('covers the highlight with the shape moved down, and shades all but the shape moved up', () => {
    const { colour, layers } = offsetCelShape('M0 0 L9 9 Z', colours, [], 5, 2.5);
    const path = { data: 'M0 0 L9 9 Z' };
    expect(colour).toBe('light');
    expect(layers).toMatchObject([
      {
        colour: 'base',
        fillRule: 'nonzero',
        path: { rects: [], added: [{ path, transform: { a: 1, d: 1, e: 1, f: 2.5 } }] },
      },
      {
        colour: 'shade',
        fillRule: 'evenodd',
        path: { rects: [[-200, -200, 400, 400]], added: [{ path, transform: { e: -2, f: -5 } }] },
      },
    ]);
  });
});

it('symmetric adds the same path upside down', () => {
  expect(symmetric('M1 -2 L3.5 4 Z')).toBe('M1 -2 L3.5 4 Z M1 2 L3.5 -4 Z');
});
