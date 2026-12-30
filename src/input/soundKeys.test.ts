import { describe, expect, it } from 'vitest';
import { inputWith } from '../game/testHelpers';
import { createKeyboard } from './keyboard';
import { listenForSoundKeys } from './soundKeys';

function setUp(): {
  target: EventTarget;
  toggled: string[];
  press: (code: string, options?: Partial<KeyboardEvent>) => Event;
} {
  const target = new EventTarget();
  const toggled: string[] = [];
  listenForSoundKeys(target, {
    toggleMusic: () => toggled.push('music'),
    toggleEffects: () => toggled.push('effects'),
  });
  return {
    target,
    toggled,
    press(code, options) {
      const event = Object.assign(new Event('keydown', { cancelable: true }), {
        code,
        repeat: false,
        ctrlKey: false,
        altKey: false,
        metaKey: false,
        ...options,
      });
      target.dispatchEvent(event);
      return event;
    },
  };
}

describe('sound keys', () => {
  it.each([
    ['KeyM', 'music'],
    ['KeyN', 'effects'],
  ])('%s switches %s once per press, even when held', (code, sound) => {
    const { toggled, press } = setUp();
    press(code);
    press(code, { repeat: true });
    expect(toggled).toEqual([sound]);
    press(code);
    expect(toggled).toEqual([sound, sound]);
  });

  it.each(['ctrlKey', 'altKey', 'metaKey'] as const)('leave browser shortcuts with %s alone', (modifier) => {
    const { toggled, press } = setUp();
    expect(press('KeyN', { [modifier]: true }).defaultPrevented).toBe(false);
    expect(toggled).toEqual([]);
  });

  it('ignore every other key', () => {
    const { toggled, press } = setUp();
    expect(press('KeyP').defaultPrevented).toBe(false);
    expect(toggled).toEqual([]);
  });

  it('never reach the game', () => {
    const { target, press } = setUp();
    const keyboard = createKeyboard(target);
    press('KeyM');
    press('KeyN');
    expect(keyboard.sample()).toEqual(inputWith());
  });
});
