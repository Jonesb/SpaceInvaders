import { isKeyboardEvent } from './keyboard';

export interface SoundSwitches {
  toggleMusic(): void;
  toggleEffects(): void;
}

/** M and N work on every screen, so they bypass the game's input and the rules never see them. */
export function listenForSoundKeys(target: EventTarget, switches: SoundSwitches): void {
  target.addEventListener('keydown', (event) => {
    if (!isKeyboardEvent(event) || event.ctrlKey || event.altKey || event.metaKey) return;
    if (event.code !== 'KeyM' && event.code !== 'KeyN') return;
    event.preventDefault();
    if (event.repeat) return;
    if (event.code === 'KeyM') {
      switches.toggleMusic();
    } else {
      switches.toggleEffects();
    }
  });
}
