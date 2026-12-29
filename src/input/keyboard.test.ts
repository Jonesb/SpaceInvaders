import { describe, expect, it } from 'vitest';
import { inputWith } from '../game/testHelpers';
import { createKeyboard } from './keyboard';
import type { Keyboard } from './keyboard';

interface KeyOptions {
  readonly repeat?: boolean;
  readonly ctrlKey?: boolean;
  readonly altKey?: boolean;
  readonly metaKey?: boolean;
}

function keyEvent(type: 'keydown' | 'keyup', code: string, options: KeyOptions = {}): Event {
  return Object.assign(new Event(type, { cancelable: true }), {
    code,
    repeat: false,
    ctrlKey: false,
    altKey: false,
    metaKey: false,
    ...options,
  });
}

function setUp(): {
  keyboard: Keyboard;
  down: (code: string, options?: KeyOptions) => Event;
  up: (code: string) => void;
  blur: () => void;
} {
  const target = new EventTarget();
  return {
    keyboard: createKeyboard(target),
    down(code, options) {
      const event = keyEvent('keydown', code, options);
      target.dispatchEvent(event);
      return event;
    },
    up(code) {
      target.dispatchEvent(keyEvent('keyup', code));
    },
    blur() {
      target.dispatchEvent(new Event('blur'));
    },
  };
}

describe('held keys', () => {
  it.each([
    ['ArrowLeft', { moveX: -1 }],
    ['KeyA', { moveX: -1 }],
    ['ArrowRight', { moveX: 1 }],
    ['KeyD', { moveX: 1 }],
    ['ArrowUp', { moveY: -1 }],
    ['KeyW', { moveY: -1 }],
    ['ArrowDown', { moveY: 1 }],
    ['KeyS', { moveY: 1 }],
    ['Space', { fire: true }],
    ['KeyX', { charge: true }],
    ['KeyK', { charge: true }],
  ] as const)('%s acts on every step until it is released', (code, expected) => {
    const { keyboard, down, up } = setUp();
    down(code);
    expect(keyboard.sample()).toEqual(inputWith(expected));
    expect(keyboard.sample()).toEqual(inputWith(expected));
    up(code);
    expect(keyboard.sample()).toEqual(inputWith());
  });

  it('cancel out when they are opposites', () => {
    const { keyboard, down } = setUp();
    down('ArrowLeft');
    down('ArrowRight');
    expect(keyboard.sample().moveX).toBe(0);
  });

  it('keep acting while a second key for the same action is held', () => {
    const { keyboard, down, up } = setUp();
    down('ArrowUp');
    down('KeyW');
    up('KeyW');
    expect(keyboard.sample().moveY).toBe(-1);
  });
});

describe('taps', () => {
  it('between two steps count for exactly one step', () => {
    const { keyboard, down, up } = setUp();
    down('Space');
    up('Space');
    expect(keyboard.sample().fire).toBe(true);
    expect(keyboard.sample().fire).toBe(false);
  });
});

describe('Enter, pause and switching weapon', () => {
  it.each([
    ['Enter', { confirm: true }],
    ['KeyP', { pause: true }],
    ['Escape', { pause: true }],
    ['KeyE', { nextWeapon: true }],
    ['KeyQ', { previousWeapon: true }],
  ] as const)('%s counts once per press, even when held', (code, expected) => {
    const { keyboard, down, up } = setUp();
    down(code);
    expect(keyboard.sample()).toEqual(inputWith(expected));
    down(code, { repeat: true });
    expect(keyboard.sample()).toEqual(inputWith());
    up(code);
    down(code);
    expect(keyboard.sample()).toEqual(inputWith(expected));
  });
});

describe('losing focus', () => {
  it('releases held keys and forgets presses that were not read yet', () => {
    const { keyboard, down, blur } = setUp();
    down('ArrowUp');
    down('KeyX');
    down('KeyP');
    blur();
    expect(keyboard.sample()).toEqual(inputWith());
  });
});

describe('browser defaults', () => {
  it('are prevented for mapped keys, including repeats', () => {
    const { down } = setUp();
    expect(down('Space').defaultPrevented).toBe(true);
    expect(down('ArrowDown', { repeat: true }).defaultPrevented).toBe(true);
  });

  it('are left alone for other keys', () => {
    const { down } = setUp();
    expect(down('Tab').defaultPrevented).toBe(false);
  });

  it.each(['ctrlKey', 'altKey', 'metaKey'] as const)('are left alone with %s held', (modifier) => {
    const { keyboard, down } = setUp();
    expect(down('KeyD', { [modifier]: true }).defaultPrevented).toBe(false);
    expect(keyboard.sample()).toEqual(inputWith());
  });
});
