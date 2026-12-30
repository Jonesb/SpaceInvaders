import { beforeAll, describe, expect, it, vi } from 'vitest';
import { SHIELD } from '../game/config';
import { countDown } from '../game/timers';

let isBubbleShown: (secondsLeft: number) => boolean;

beforeAll(async () => {
  // Node has no Path2D, and the module builds its shapes as it loads.
  vi.stubGlobal('Path2D', vi.fn());
  ({ isBubbleShown } = await import('./shield'));
});

describe('the shield bubble', () => {
  /** Whether each step of one whole shield shows the bubble, and how many steps that lasts. */
  function phases(): { isShown: boolean; steps: number }[] {
    const found: { isShown: boolean; steps: number }[] = [];
    for (let left: number = SHIELD.activeSeconds; left > 0; left = countDown(left)) {
      const isShown = isBubbleShown(left);
      const current = found.at(-1);
      if (current?.isShown === isShown) current.steps += 1;
      else found.push({ isShown, steps: 1 });
    }
    return found;
  }

  it('is steady for 4 s, then blinks twice a second, and ends showing', () => {
    const [steady, ...blinks] = phases();
    expect(steady?.isShown).toBe(true);
    expect(Math.abs((steady?.steps ?? 0) - 240)).toBeLessThanOrEqual(1);

    expect(blinks.map(({ isShown }) => isShown)).toEqual([
      false, true, false, true, false, true, false, true,
    ]);
    for (const { steps } of blinks) expect(Math.abs(steps - 15)).toBeLessThanOrEqual(1);
  });

  it('is never shown without protection', () => {
    expect(isBubbleShown(0)).toBe(false);
  });
});
