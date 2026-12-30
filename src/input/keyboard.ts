import type { Input } from '../game/types';

type Action =
  | 'left'
  | 'right'
  | 'up'
  | 'down'
  | 'fire'
  | 'charge'
  | 'confirm'
  | 'pause'
  | 'nextWeapon'
  | 'previousWeapon';

const ACTION_BY_CODE: ReadonlyMap<string, Action> = new Map<string, Action>([
  ['ArrowLeft', 'left'],
  ['KeyA', 'left'],
  ['ArrowRight', 'right'],
  ['KeyD', 'right'],
  ['ArrowUp', 'up'],
  ['KeyW', 'up'],
  ['ArrowDown', 'down'],
  ['KeyS', 'down'],
  ['Space', 'fire'],
  ['KeyX', 'charge'],
  ['KeyK', 'charge'],
  ['Enter', 'confirm'],
  ['KeyP', 'pause'],
  ['Escape', 'pause'],
  ['KeyE', 'nextWeapon'],
  ['KeyQ', 'previousWeapon'],
]);

export interface Keyboard {
  /** Reads the keys for one step. Call it exactly once per step. */
  sample(): Input;
}

export function createKeyboard(target: EventTarget): Keyboard {
  const heldCodes = new Set<string>();
  /** Presses since the last sample, so that a tap between two steps still counts. */
  const pressed = new Set<Action>();

  target.addEventListener('keydown', (event) => {
    if (!isKeyboardEvent(event)) return;
    const action = ACTION_BY_CODE.get(event.code);
    if (action === undefined || event.ctrlKey || event.altKey || event.metaKey) return;
    event.preventDefault();
    if (event.repeat) return;
    heldCodes.add(event.code);
    pressed.add(action);
  });

  target.addEventListener('keyup', (event) => {
    if (isKeyboardEvent(event)) heldCodes.delete(event.code);
  });

  target.addEventListener('blur', () => {
    heldCodes.clear();
    pressed.clear();
  });

  return {
    sample() {
      const active = new Set(pressed);
      for (const code of heldCodes) {
        const action = ACTION_BY_CODE.get(code);
        if (action !== undefined) active.add(action);
      }
      const input: Input = {
        moveX: Number(active.has('right')) - Number(active.has('left')),
        moveY: Number(active.has('down')) - Number(active.has('up')),
        fire: active.has('fire'),
        charge: active.has('charge'),
        confirm: pressed.has('confirm'),
        pause: pressed.has('pause'),
        nextWeapon: pressed.has('nextWeapon'),
        previousWeapon: pressed.has('previousWeapon'),
      };
      pressed.clear();
      return input;
    },
  };
}

export function isKeyboardEvent(event: Event): event is KeyboardEvent {
  return 'code' in event;
}
